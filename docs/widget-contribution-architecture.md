# Widget Contribution Architecture

Status: historical design note. The current implementation has moved past the
`widgets/builtin` / React module aggregation model. Maintained widgets now build
installable `.wk-widget.zip` packages and are preinstalled from app resources.
Use [Preinstalled Widget Zip Architecture](./preinstalled-widget-zip-architecture.md)
as the source of truth for packaging and app startup behavior.

This document defines the target architecture for Working Kit widgets. It is intentionally stricter than the current MVP code because it describes the shape we need before supporting many built-in widgets and external widget packages.

For the source-agnostic runtime plan that makes built-in and external widgets share the same implementation path, see [Unified Widget Runtime](./unified-widget-runtime.md).

## Core Problem

The desktop host must not grow a field, action, or type every time a widget is added.

This is wrong:

```ts
interface WidgetContributionContext {
  hydration: ReminderConfig;
  standup: ReminderConfig;
  notes: NoteItem[];
  flyovers: FlyoverToast[];
  actions: {
    updateHydration(config: ReminderConfig): void;
    updateStandup(config: ReminderConfig): void;
    addNote(): void;
    beginNoteDrag(...): void;
  };
}
```

That design makes the platform package and host app know the private business model of every widget. It does not scale to dozens of built-in widgets, and it cannot support third-party widgets that live outside this repository.

The target design is:

- The platform exposes generic capabilities.
- Each widget owns its own data model, state transitions, UI, and schedule behavior.
- The host renders contributions by slot and gives widgets a scoped runtime.
- Adding a widget package does not require changing `apps/desktop` or `packages/widget-sdk`.

## Non-Negotiable Rules

- `packages/widget-sdk` must not contain widget-specific names such as `hydration`, `standup`, `NoteItem`, `FlyoverToast`, `ReminderKind`, or `beginNoteDrag`.
- `apps/desktop` must not import concrete widget UI components.
- `apps/desktop` must not store per-widget business state in top-level React state.
- Each widget package owns its manifest, default settings, storage keys, domain types, UI surfaces, schedules, and commands.
- A built-in widget package should be shaped like a future external widget package.
- `widgets/builtin` is only an aggregator for bundled widgets; it must not contain widget business logic.

## Package Boundaries

```text
packages/shared
  Manifest schema, installed-widget records, validation helpers.
  No React, no widget UI, no widget-specific business types.

packages/widget-sdk
  Runtime capabilities and protocol types used by widget packages.
  No React and no widget-specific business types.

packages/widget-react
  Optional React helper layer for UI contributions.
  Generic React slots and component props only.
  No widget-specific business types.

widgets/<widget-id>
  One widget package.
  Owns manifest, defaults, domain types, state, UI surfaces, schedules, overlay routes.

widgets/builtin
  Aggregates bundled widget packages.
  Exports builtInWidgetModules, records, and manifests.
  No business logic.

apps/desktop
  Host shell, registry, windowing, native capability bridge, slot rendering.
  No concrete widget UI and no per-widget business state.
```

## Public SDK Shape

`@working-kit/widget-sdk` should expose platform primitives only:

```ts
export interface WidgetRuntime {
  widgetId: string;
  storage: ScopedStorage;
  settings: ScopedSettings;
  overlay: OverlayService;
  schedule: ScheduleService;
  notification: NotificationService;
  events: WidgetEventBus;
  logger: WidgetLogger;
}

export interface WidgetModule {
  manifest: WidgetManifest;
  activate(context: WidgetActivationContext): WidgetContribution[];
}

export interface WidgetActivationContext {
  runtime: WidgetRuntime;
  host: WidgetHostInfo;
}
```

The SDK may include generic helpers:

```ts
createWidgetOverlayRoute(widgetId, surface, ...segments)
parseWidgetOverlayRoute(route, widgetId, surface)
defineWidgetModule(module)
```

The SDK must not include:

```ts
ReminderKind
ReminderConfig
NoteItem
FlyoverToast
updateHydration
updateStandup
beginNoteDrag
```

Those belong to individual widget packages.

## React Contribution Layer

React should be optional and separate from the core SDK. A future `@working-kit/widget-react` package can define generic UI contribution helpers:

```ts
export interface WidgetComponentProps {
  runtime: WidgetRuntime;
  route?: WidgetRoute;
  host: WidgetHostInfo;
}

export type ReactWidgetContribution =
  | {
      slot: "dashboard.hero";
      component: ComponentType<WidgetComponentProps>;
    }
  | {
      slot: "dashboard.card";
      component: ComponentType<WidgetComponentProps>;
    }
  | {
      slot: "settings.section";
      component: ComponentType<WidgetComponentProps>;
    }
  | {
      slot: "nav.tab";
      id: string;
      label: string;
      icon?: ComponentType;
      component: ComponentType<WidgetComponentProps>;
    }
  | {
      slot: "overlay.route";
      surface: string;
      component: ComponentType<WidgetComponentProps>;
    };
```

The important point is that props are generic. A hydration widget can define `HydrationSettings` internally, but that type does not escape into the public platform context.

## Host Responsibilities

The desktop host owns platform state only:

```ts
interface HostState {
  installedWidgets: WidgetInstallRecord[];
  enabledWidgetIds: Set<string>;
  globalSettings: GlobalSettings;
  nativeAvailable: boolean;
}
```

The desktop host renders generic slots:

```ts
renderSlot("dashboard.hero")
renderSlot("dashboard.card")
renderSlot("settings.section")
renderSlot("nav.tab")
renderOverlayRoute(route)
```

The desktop host provides capability implementations:

```ts
runtime.storage.get(...)
runtime.storage.set(...)
runtime.overlay.open(...)
runtime.schedule.register(...)
runtime.notification.send(...)
```

The host does not call widget-specific actions such as `updateHydration`, `addNote`, or `startFlyover`. The widget calls generic runtime capabilities from inside its own package.

## Widget Package Shape

Each widget package should be self-contained:

```text
widgets/hydration
  package.json
  manifest.json
  src/index.ts
  src/domain.ts
  src/state.ts
  src/schedule.ts
  src/surfaces/DashboardCard.tsx
  src/surfaces/SettingsSection.tsx
  src/surfaces/ToastOverlay.tsx
```

The entry point exports a module:

```ts
export default defineWidgetModule({
  manifest,
  activate({ runtime }) {
    return [
      dashboardCard(HydrationCard),
      settingsSection(HydrationSettings),
      overlayRoute("toast", HydrationToast),
      backgroundSchedule("hydration-reminder", async () => {
        const settings = await runtime.settings.get<HydrationSettings>("settings");
        if (shouldRemind(settings)) {
          await runtime.overlay.open("toast");
        }
      })
    ];
  }
});
```

All hydration-specific code stays inside `widgets/hydration`:

```ts
interface HydrationSettings {
  enabled: boolean;
  intervalMinutes: number;
  tone: "gentle" | "direct";
}

interface HydrationState {
  lastTriggeredAt?: string;
}
```

No other package needs these types.

## Built-In Widgets

Built-in widgets should be treated as bundled external packages:

```text
widgets/flight-prompt
widgets/hydration
widgets/standup
widgets/sticky-notes
widgets/builtin
```

`widgets/builtin` should do only this:

```ts
import flightPrompt from "@working-kit/widget-flight-prompt";
import hydration from "@working-kit/widget-hydration";
import standup from "@working-kit/widget-standup";
import stickyNotes from "@working-kit/widget-sticky-notes";

export const builtInWidgetModules = [
  flightPrompt,
  hydration,
  standup,
  stickyNotes
];
```

If a fifth built-in widget is added, the expected change is:

- Add `widgets/new-widget`.
- Add one import and one array entry in `widgets/builtin`.
- Do not edit `packages/widget-sdk`.
- Do not edit `apps/desktop/src/app/ControlCenter.tsx`.
- Do not edit host contribution context types.

## External Widget Loading

External widgets should resolve to the same normalized widget shape as built-in widgets. The loading path can differ by runtime maturity:

1. MVP: local package bundles installed from folder or zip.
2. Later: signed bundles with prebuilt JS assets.
3. Later: remote marketplace metadata and update checks.

Regardless of loading source, the host receives:

```ts
WidgetInstallRecord
ResolvedWidget
```

The host should not care whether the module came from `widgets/builtin`, a local folder, or a downloaded package.

The host must not give external widgets a reduced contribution path. External widgets must be able to contribute dashboard cards, settings sections, nav tabs, background tasks, widget actions, and overlay routes through the same slot renderer as built-in widgets.

## Storage Model

Widget storage is scoped by widget ID:

```text
appData/
  widgets/
    com.workingkit.hydration/
      settings.json
      state.json
    com.example.third-party/
      settings.json
      state.json
```

The host may implement the storage backend, but it must expose only scoped APIs to the widget:

```ts
runtime.storage.get<T>("state")
runtime.storage.set("state", value)
runtime.settings.get<T>()
runtime.settings.set(value)
```

Widgets should not read or write host global storage keys directly.

## Scheduling Model

Reminders are not special platform concepts. They are widget schedules.

Hydration can register:

```ts
runtime.schedule.register({
  id: "hydration-reminder",
  everyMinutes: settings.intervalMinutes,
  handler: async () => {
    await runtime.overlay.open("toast");
  }
});
```

Standup can do the same in its own package. The host scheduler only knows schedule IDs, widget IDs, timing, and callback dispatch. It does not know what hydration or standup means.

## Overlay Model

Overlay routes are namespaced:

```text
#/overlay/widget/<widget-id>/<surface>/<optional-widget-segments>
```

Examples:

```text
#/overlay/widget/com.workingkit.flight-prompt/flyover
#/overlay/widget/com.workingkit.hydration/toast
#/overlay/widget/com.workingkit.sticky-notes/note/note-1
```

The host parses only the generic route. The widget owns the surface and remaining route segments.

## Migration Plan

1. Move all widget-specific types out of `packages/widget-sdk`.
2. Split React contribution helpers into `packages/widget-react`.
3. Replace the current broad `WidgetContributionContext` with generic `WidgetRuntime`.
4. Move hydration state and reminder logic into `widgets/hydration`.
5. Move standup state and reminder logic into `widgets/standup`.
6. Move note model, note persistence, and drag behavior into `widgets/sticky-notes`.
7. Move flyover state and trigger logic into `widgets/flight-prompt`.
8. Make `apps/desktop` render only slots and overlay routes.
9. Keep `widgets/builtin` as an aggregator only.
10. Add tests that fail if SDK exports widget-specific business names.

## Acceptance Checks

- Searching `packages/widget-sdk` for `hydration`, `standup`, `NoteItem`, `FlyoverToast`, or `ReminderKind` returns no production code hits.
- Adding a new built-in widget does not modify `apps/desktop/src/app/ControlCenter.tsx`.
- Adding a new built-in widget does not modify `packages/widget-sdk`.
- Each widget package can build independently.
- `widgets/builtin` has no UI components and no widget business logic.
- The desktop host can disable or uninstall a widget without knowing its internal state shape.
- External widget modules can be loaded into the same registry shape as built-in widget modules.

## Anti-Patterns

Do not add this to a platform context:

```ts
hydration: HydrationState;
updateHydration(next: HydrationState): void;
```

Use this instead:

```ts
const state = await runtime.storage.get<HydrationState>("state");
await runtime.storage.set("state", nextState);
```

Do not add a host action for a widget feature:

```ts
actions.beginNoteDrag(...)
```

Keep it inside the widget package:

```ts
function StickyNoteCard() {
  const drag = useNoteDrag(runtime);
  return <article onPointerDown={drag.start} />;
}
```

Do not add a platform enum for widget-specific routes:

```ts
type OverlayKind = "flight" | "hydration" | "standup" | "note";
```

Use widget-owned surfaces:

```ts
runtime.overlay.open("toast");
runtime.overlay.open("note", { noteId });
```
