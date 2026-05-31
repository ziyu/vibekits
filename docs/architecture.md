# Working Kit Architecture

Working Kit is a desktop widget platform built as a small monorepo. The repo should stay easy to navigate while keeping hard boundaries between the desktop shell, widget SDK contracts, built-in widget packages, and example third-party widgets.

## Workspace Layout

```text
apps/desktop
  src
    app/             React app composition, routing, and top-level providers
    components/      Shared UI primitives that are not tied to one feature
    features/        Product features such as dashboard, widgets, notes, settings
    hooks/           React hooks for persistence, routing, and runtime state
    lib/             Browser/Tauri integration helpers and pure utilities
    overlays/        Desktop overlay windows rendered by Tauri webviews
    styles/          CSS split by app shell and overlay surfaces
    widgets/         Host-side widget registry only; no concrete widget UI
  src-tauri
    src
      commands.rs    Tauri command registration surface
      plugins.rs     Local widget install registry and manifest validation
      storage.rs     Local app data and widget data isolation
      tray.rs        System tray setup
      windowing.rs   Desktop overlay window creation and window controls

packages/shared      Manifest schema, shared types, validation helpers
packages/widget-sdk  Runtime capabilities and non-React protocol types used by widget packages
packages/widget-react React slot contribution helpers used by React widget packages
widgets/flight-prompt
widgets/hydration
widgets/standup
widgets/sticky-notes Independent built-in widget packages
widgets/builtin      Aggregates built-in widget packages for the desktop app
examples/widgets     Importable example widget packages
docs                 Architecture and refactor notes
```

## Runtime Surfaces

The desktop app has two UI surfaces:

- Control center: the main `Working Kit` window for managing widgets, notes, settings, and reminders.
- Desktop overlays: separate Tauri windows opened on routes under `#/overlay/...`.

Overlay windows must be transparent, borderless, always-on-top, skipped from the taskbar, and independently closable. Flyover overlays are click-through and auto-close after the animation. Reminder and note overlays accept pointer input. Sticky note overlays can be dragged by a dedicated handle and closed through a native command.

## Widget UI Contributions

The detailed widget contribution design is in [Widget Contribution Architecture](./widget-contribution-architecture.md). The source-agnostic runtime target is in [Unified Widget Runtime](./unified-widget-runtime.md). The next packaging target is in [Preinstalled Widget Zip Architecture](./preinstalled-widget-zip-architecture.md). The short version: the SDK owns platform protocol only, widget packages own their own domain types and state, and the desktop host renders generic slots through one unified pipeline.

The host renders widget UI through contribution points instead of importing concrete widget screens. A widget contribution can provide:

- Dashboard hero content and metric cards.
- Settings sections.
- Sidebar tabs and their page content.
- Background components such as schedules.
- Browser-preview overlay instances.
- Desktop overlay route renderers for `#/overlay/...` windows.

The runtime contract lives in `packages/widget-sdk`, React contribution helpers live in `packages/widget-react`, and the host registry lives in `apps/desktop/src/widgets/registry.tsx`. Maintained widget UI lives in independent package projects under `widgets/<widget-name>`; the target is for those packages to build `.wk-widget.zip` artifacts and install through the same runtime path as third-party widgets. `ControlCenter.tsx` and `App.tsx` should only call registry helpers such as `resolveWidgets`, `renderSlot`, `getWidgetTabs`, and `renderWidgetOverlayRoute`.

Widget UI is registered as a `WidgetModule`:

- `manifest`: the widget identity, permissions, and package metadata.
- `activate`: returns generic slot contributions for a scoped widget runtime.

This separation mirrors the external-widget loading path: the host validates and owns records, while each widget package exports or declares contribution descriptors keyed by its manifest ID. A built-in widget is organized like an external package:

```text
widgets/<widget-slug>
  package.json
  tsconfig.json
  src/index.tsx          Manifest, install record, WidgetModule, and surfaces
```

The desktop app must not import concrete widget UI files. It imports the aggregate `@working-kit/builtin-widgets` package today, but that package is only a bundled source adapter input. Installed zip widgets and bundled widgets must both normalize to the same resolved widget shape before the host renders dashboard cards, settings sections, nav tabs, background tasks, or overlay routes.

Do not add source-specific helpers such as `getExternalDashboardCards` or `getBuiltInWidgetTabs`. Source-specific behavior belongs only in widget source adapters. The rest of the host should call generic slot functions such as `renderSlot("dashboard.card")`, `renderSlot("settings.section")`, and `renderOverlayRoute(route)`.

Desktop overlay routes use a namespaced shape: `#/overlay/widget/<widget-id>/<surface>/...`. Each widget owns its route segments through the contribution `overlay` hook; the host only parses the generic route.

Installed widget records still come from manifests, and enabled state controls whether a contribution is visible. Built-in and installed widgets must not diverge into different feature tiers. External widgets should be able to contribute dashboard surfaces, settings sections, nav tabs, background tasks, actions, and overlay routes through the same model as built-in widgets.

## Frontend Boundaries

- `app/` owns route selection and decides whether to render the control center or an overlay.
- `features/` owns normal product screens inside the control center.
- `apps/desktop/src/widgets/` owns host-side registration and contribution fan-out only.
- `widgets/<widget-package>/` owns widget-provided UI surfaces for the control center, browser-preview transients, and desktop overlay routes.
- `overlays/` owns shared overlay window helpers.
- `hooks/` owns reusable stateful logic such as localStorage persistence and overlay route parsing.
- `lib/native.ts` is the only place React code should call Tauri commands or plugins directly.
- `lib/native.ts` remains generic; widget-specific overlay launch behavior belongs in widget packages.

## Native Boundaries

- `main.rs` should only compose plugins, commands, tray setup, and the Tauri builder.
- `commands.rs` exposes Tauri command functions and delegates to focused modules.
- `plugins.rs` owns local widget package install, uninstall, registry reads/writes, and manifest validation.
- `storage.rs` owns app data directories and per-widget JSON data.
- `windowing.rs` owns overlay window creation, closing, click-through, and dragging.
- `tray.rs` owns tray menu setup.

## Data Flow

- Browser preview stores UI state in `localStorage`.
- Tauri runtime stores installed third-party plugins and widget data in the app data directory.
- Built-in widgets use the same manifest and `WidgetModule` shape as installed widgets, but are shipped as workspace packages under `widgets/*`.
- Third-party widget calls must go through the restricted SDK and Tauri command layer.

## Rules Of Thumb

- New control-center screens go under `features/<feature>`.
- New widget UI goes into its own package and must be exposed through a `WidgetModule`.
- New desktop widget windows should render through the widget contribution `overlay` hook and use helpers from `overlays`.
- New Tauri capabilities go through `lib/native.ts` first, then a narrow command in `src-tauri/src/commands.rs`.
- Do not add more behavior to `App.tsx` or `main.rs`; split first.
