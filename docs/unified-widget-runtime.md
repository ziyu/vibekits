# Unified Widget Runtime

Status: historical runtime refactor note. The current implementation no longer
uses host-compiled built-in React widget modules. Maintained widgets are
packaged as `.vibekits-widget.zip` files and preinstalled from app resources. Use
[Preinstalled Widget Zip Architecture](./preinstalled-widget-zip-architecture.md)
as the current source of truth for widget sources and app packaging.

This document defines the next architecture step for VibeKits: built-in widgets and external widgets must use the same registry, contribution descriptors, runtime capabilities, bridge, and slot renderer.

The goal is not merely that external widgets can be installed. The goal is that an installed widget can contribute UI and behavior with the same power model as a bundled widget, without creating a second lower-quality implementation path.

The next packaging step is defined in [Preinstalled Widget Zip Architecture](./preinstalled-widget-zip-architecture.md): the long-term target is to remove host-compiled built-in widget UI entirely and ship maintained widgets as preinstalled `.vibekits-widget.zip` packages.

## Design Goal

VibeKits has two widget sources:

- **Bundled source**: widgets shipped with the app, currently under `widgets/*`.
- **Installed source**: widgets imported by the user from a folder or `.vibekits-widget.zip`.

These sources may differ in how files are discovered, loaded, cached, signed, or updated. They must not differ in how the host understands widget capabilities.

The host should normalize both sources into one runtime shape:

```ts
interface ResolvedWidget {
  record: WidgetInstallRecord;
  manifest: WidgetManifest;
  contributions: WidgetContributionDescriptor[];
  surfaces: WidgetSurfaceDescriptor[];
  source: WidgetSourceAdapter;
}
```

After this normalization, the rest of the app must not know whether a widget is bundled or installed.

## Non-Negotiable Rules

- There must be one widget registry.
- There must be one contribution descriptor model.
- There must be one slot rendering pipeline.
- There must be one scoped runtime API.
- There must be one permission check path.
- There must be one storage and settings isolation model.
- There must be one overlay/window creation path.
- Built-in widgets must declare contributions the same way external widgets declare contributions.
- External widgets must not be limited to a weaker "preview card" path.
- Host code must not contain functions such as `getExternalDashboardCards` or `renderBuiltInTabs` that encode source-specific behavior.

The only source-specific code should live at the boundary:

```text
WidgetSourceAdapter
  resolve package files
  read manifest
  read entry assets
  validate signature or trust policy
  return normalized widget definition
```

Everything after that boundary is shared.

## Current Problem To Fix

The current MVP has two paths:

```text
Built-in widget
  React module -> activate() -> React contribution -> host slot renderer

External widget
  manifest record -> custom external iframe helper -> special dashboard/action handling
```

That split is useful for proving the idea, but it is not the target architecture. It creates feature skew:

- Built-in widgets can contribute tabs and settings through React modules.
- External widgets currently only get a narrow iframe/card/open flow.
- The host has to learn source-specific rendering behavior.
- Every new contribution slot risks needing two implementations.

The next refactor should remove that split.

## Unified Package Contract

Every widget package, bundled or installed, has a manifest and a set of surfaces.

```json
{
  "id": "com.example.breath-break",
  "name": "Breath Break",
  "version": "1.0.0",
  "entry": "index.html",
  "permissions": ["storage", "settings", "schedule", "notification", "overlay", "window"],
  "surfaces": {
    "main": {
      "entry": "index.html"
    },
    "settings": {
      "entry": "settings.html"
    },
    "toast": {
      "entry": "toast.html",
      "window": {
        "kind": "overlay",
        "width": 380,
        "height": 220,
        "position": "bottom-right",
        "transparent": true,
        "clickThrough": false
      }
    }
  },
  "contributions": [
    {
      "id": "dashboard",
      "slot": "dashboard.card",
      "label": "Micro breathing reset",
      "surface": "main"
    },
    {
      "id": "settings",
      "slot": "settings.section",
      "label": "Breath Break",
      "surface": "settings"
    },
    {
      "id": "tab",
      "slot": "nav.tab",
      "label": "Breaks",
      "surface": "main"
    },
    {
      "id": "toast",
      "slot": "overlay.route",
      "label": "Break reminder",
      "surface": "toast"
    }
  ]
}
```

For MVP compatibility, `entry` can remain shorthand for `surfaces.main.entry`, but the target contract should be surface-first.

## Contribution Slots

Contribution slots are generic host extension points. They are not widget types.

Recommended slots:

```ts
type WidgetContributionSlot =
  | "dashboard.hero"
  | "dashboard.card"
  | "settings.section"
  | "nav.tab"
  | "overlay.route"
  | "background"
  | "widget.action";
```

### `dashboard.hero`

Large dashboard contribution. Useful for a primary interactive widget or status strip.

### `dashboard.card`

Dashboard metric or compact interactive panel. Breath Break can render its small breathing panel here.

### `settings.section`

Settings page contribution. A widget may provide a custom settings surface, or the host may auto-render settings from `settingsSchema` when no custom surface is declared.

### `nav.tab`

Sidebar tab contribution. This gives a widget a full-page work area inside the control center. The tab content is just another widget surface.

### `overlay.route`

Desktop overlay contribution. This powers flyover hints, reminder toasts, sticky notes, timers, and any always-on-top widget window.

### `background`

Long-lived background contribution for schedules, timers, event subscriptions, and state machines. The host starts it when the widget is enabled.

### `widget.action`

Action shown in the widget manager, tray menu, command palette, or future quick launcher. Actions should call runtime commands or open widget surfaces.

## Unified Rendering Pipeline

The host should render all slots through one path:

```ts
const widgets = await widgetRegistry.resolveEnabledWidgets();

function renderSlot(slot: WidgetContributionSlot) {
  return widgets.flatMap((widget) =>
    widget.contributions
      .filter((contribution) => contribution.slot === slot)
      .map((contribution) => (
        <WidgetSurface
          key={`${widget.manifest.id}:${contribution.id}`}
          widget={widget}
          contribution={contribution}
        />
      ))
  );
}
```

The host should not have separate helpers for built-in and external widgets:

```ts
// Wrong
getWidgetDashboardCards(context)
getExternalDashboardCards(widgets, context)

// Target
renderSlot("dashboard.card")
```

The renderer decides frame geometry from the slot:

- Dashboard and settings render inline.
- Tabs render as full control-center pages.
- Overlay routes render in transparent Tauri windows or web fallback layers.
- Background tasks run headlessly and do not render DOM.
- Actions render as host buttons but dispatch widget-owned commands.

## Unified Surface Renderer

A surface is the thing the contribution points at. The host should support multiple renderer implementations behind one component.

```ts
interface WidgetSurfaceDescriptor {
  id: string;
  entry: string;
  renderer?: "webview" | "iframe" | "react-module";
  window?: WidgetWindowDefaults;
}
```

Initial renderers:

- `iframe`: loads an installed or bundled HTML entry into an isolated frame.
- `react-module`: development convenience for bundled React widgets.
- `webview`: future direct Tauri webview loading for installed widget windows.

Important: renderer type is not the same as widget source. A bundled widget can render through iframe if we ship it as static assets. An installed widget can render through a JS module if we later support signed compiled modules. The host slot pipeline must not branch on source.

VibeKits supports two development modes for both bundled and installed widget records:

- `iframe`: package ships HTML/CSS/JS surfaces and talks to the host through `window.__WIDGET_HOST__`.
- `react-module`: package is linked into the app build and contributes React components directly.

Bundled widgets commonly use `react-module` during first-party development, but may also ship static iframe surfaces. Installed zip/folder widgets commonly use `iframe`, but a development build can resolve an installed record to a linked module with the same widget ID. The registry and renderer must treat both as surface renderers, not as separate widget classes.

Target component:

```tsx
function WidgetSurface({ widget, contribution }: Props) {
  const surface = widget.surfaces[contribution.surface];
  const runtime = runtimeFactory.create(widget.manifest.id);

  return surfaceRenderer.render({
    widget,
    contribution,
    surface,
    runtime
  });
}
```

## Unified Runtime API

All widget surfaces receive the same scoped runtime, regardless of source or renderer.

```ts
interface WidgetRuntime {
  widgetId: string;
  host: WidgetHostInfo;
  storage: WidgetStorageArea;
  settings: WidgetStorageArea;
  schedule: WidgetScheduleService;
  overlay: WidgetOverlayService;
  window: WidgetWindowService;
  notification: WidgetNotificationService;
  events: WidgetEventBus;
  logger: WidgetLogger;
}
```

The host may expose this runtime differently depending on renderer:

- React module: direct props.
- Iframe: `window.__WIDGET_HOST__.invoke(...)` bridge.
- Webview: Tauri command bridge.
- Background task: worker or headless JS bridge in the future.

Those are transport details. The semantic runtime contract is identical.

## Permission Model

Permissions attach to widget capabilities, not renderer type.

```text
widget calls runtime.storage.set
  -> bridge envelope includes widgetId + capability
  -> host checks installed record and enabled state
  -> host checks manifest permissions
  -> host executes scoped storage write
```

Built-in widgets may be trusted by distribution, but they should still declare permissions. The host can choose a different trust policy for bundled packages, but the code path should still pass through the same capability names and runtime APIs.

Window operations are a first-class capability. A widget that closes, drags,
reads, or resizes its current surface window must declare `window`. This keeps
the host generic: it exposes current-window primitives, while widgets decide
whether those primitives power a toast, flyover, sticky note, timer, or another
surface. The `window` capability is scoped to the caller's current widget window
and must not allow targeting arbitrary labels or other widgets.

## Overlay Model

Overlay hints are not a special external-only or built-in-only feature. They are `overlay.route` contributions plus runtime calls.

Example:

```json
{
  "id": "flyover",
  "slot": "overlay.route",
  "label": "Flyover reminder",
  "surface": "flyover"
}
```

Opening the overlay:

```ts
await runtime.overlay.open("flyover", {
  window: {
    width: 900,
    height: 160,
    position: "center-flyover",
    transparent: true,
    clickThrough: true
  },
  params: {
    message: "Drink water before the next meeting"
  }
});
```

The host only knows:

```text
widget id
surface id
window options
route params
permission check
```

The host does not know whether the overlay is a plane, toast, timer, note, or anything else.

## Settings Model

Settings support two modes, both available to built-in and external widgets.

### Schema-Rendered Settings

If a widget declares `settingsSchema` but no `settings.section`, the host can render a generic settings form.

This gives simple widgets useful settings without custom UI.

### Custom Settings Surface

If a widget declares `settings.section`, the host renders that surface in the settings page.

The widget reads and writes settings through:

```ts
await runtime.settings.get("preferences");
await runtime.settings.set("preferences", nextSettings);
```

The settings page should not know the widget's private settings type.

## Tab Model

A widget can contribute a navigation tab:

```json
{
  "id": "breaks-tab",
  "slot": "nav.tab",
  "label": "Breaks",
  "icon": "wind",
  "surface": "main"
}
```

The sidebar receives tab descriptors from the same slot renderer. Selecting the tab renders the target surface full-page.

No host code should import a widget tab component directly.

## Background Tasks And Schedules

Reminder behavior should move out of the host and into widget-owned background contributions.

```json
{
  "id": "break-schedule",
  "slot": "background",
  "surface": "worker"
}
```

The target runtime can start simple schedule descriptors first:

```ts
runtime.schedule.setInterval("break-reminder", async () => {
  await runtime.overlay.open("toast");
}, everyMinutes * 60_000);
```

Later, external widgets can run background logic in a worker-like sandbox. The host scheduler should know timing and widget ID, not business meaning.

## Source Adapters

There should be one adapter interface:

```ts
interface WidgetSourceAdapter {
  kind: "bundled" | "installed";
  list(): Promise<WidgetInstallRecord[]>;
  resolve(record: WidgetInstallRecord): Promise<ResolvedWidget>;
  readSurface(widgetId: string, surfaceId: string): Promise<WidgetSurfaceDocument>;
}
```

### Bundled Adapter

Reads bundled widget manifests and static assets from the app bundle. In development, it may map to workspace packages.

### Installed Adapter

Reads installed manifests and assets from the app data directory.

### Shared Output

Both adapters return `ResolvedWidget`. The registry merges those results, applies enabled state, and exposes the unified contribution list.

## Target Host Modules

The host-side code should converge to this layout:

```text
apps/desktop/src/widgets
  registry.ts          Resolves bundled + installed widgets through source adapters.
  sources/
    bundled.ts         Bundled source adapter.
    installed.ts       Installed source adapter.
  runtime.ts           Creates scoped runtime implementations.
  renderer.tsx         Generic WidgetSurface and renderSlot implementation.
  bridge.ts            Iframe/webview bridge protocol.
  slots.ts             Slot constants and layout metadata.
```

`ControlCenter.tsx` should call only generic primitives:

```tsx
renderSlot("dashboard.hero")
renderSlot("dashboard.card")
renderSlot("settings.section")
renderTabs("nav.tab")
renderBackgroundTasks()
```

`App.tsx` should call only:

```tsx
renderOverlayRoute(route)
```

## Manifest Versioning

Add a manifest schema version before the contribution contract grows further:

```json
{
  "schemaVersion": 1
}
```

Rules:

- v1 supports manifest, permissions, surfaces, and contribution descriptors.
- Unknown required fields should fail validation.
- Unknown optional fields should be preserved but ignored.
- Contribution slots must be validated against a known list.
- Surface IDs must be local names, not paths.
- Entry paths must stay inside the package root.

## Migration Plan

1. Define shared `WidgetContributionDescriptor`, `WidgetSurfaceDescriptor`, and slot constants in `packages/shared`.
2. Add `surfaces` to the manifest schema while preserving `entry` as `main` shorthand.
3. Replace source-specific helpers with one `ResolvedWidget` registry.
4. Convert current built-in React modules into `ResolvedWidget` objects through a bundled source adapter.
5. Convert installed zip widgets into `ResolvedWidget` objects through an installed source adapter.
6. Replace `getWidgetDashboardCards` and `getExternalDashboardCards` with `renderSlot("dashboard.card")`.
7. Replace special external open logic with `runtime.overlay.open(surface)`.
8. Add external `nav.tab` rendering through the same tab pipeline as built-ins.
9. Add external `settings.section` rendering through the same settings pipeline as built-ins.
10. Add `overlay.route` for installed widgets, using the same route parser and window creation path.
11. Move reminder timers into `background` contributions.
12. Add tests that install an external package contributing dashboard, settings, tab, and overlay surfaces.

## Acceptance Checks

- An external widget can contribute a dashboard card, settings section, nav tab, and overlay route without host source-specific code.
- A built-in widget can be packaged as static assets and still run through the same contribution pipeline.
- Adding a new contribution slot requires one slot renderer implementation, not separate built-in and external implementations.
- `apps/desktop/src/app/ControlCenter.tsx` has no widget-source-specific branching.
- `apps/desktop/src/widgets` has no widget-business-specific names.
- Permission checks run for built-in and installed widgets through the same capability names.
- Storage keys are scoped only by widget ID and area.
- Overlay routes always use `#/overlay/widget/<widget-id>/<surface>/...`.
- A widget package can be moved from `widgets/*` to an installed zip without changing its manifest contribution model.

## Anti-Patterns

Do not add source-specific rendering helpers:

```ts
getBuiltInWidgetTabs(...)
getExternalWidgetTabs(...)
```

Use one slot renderer:

```ts
renderSlot("nav.tab")
```

Do not give external widgets a reduced feature set:

```text
external widgets can only render inside a preview modal
```

External and built-in widgets should differ by trust and loading policy, not by contribution power.

Do not make overlay types platform-owned:

```ts
type OverlayKind = "flight" | "hydration" | "standup";
```

Use widget-owned surfaces:

```ts
runtime.overlay.open("flyover");
runtime.overlay.open("toast");
runtime.overlay.open("note");
```

Do not let settings leak into host state:

```ts
interface HostState {
  breathBreakSettings: BreathBreakSettings;
}
```

Use scoped widget settings:

```ts
runtime.settings.get("preferences");
runtime.settings.set("preferences", nextPreferences);
```
