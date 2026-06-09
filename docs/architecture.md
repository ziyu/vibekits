# VibeKits Architecture

VibeKits is a desktop widget platform built as a small monorepo. The repo should stay easy to navigate while keeping hard boundaries between the desktop shell, widget SDK contracts, maintained widget packages, and example third-party widgets.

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
widgets/flight-prompt
widgets/hydration
widgets/standup
widgets/sticky-notes Maintained widget packages that build .vibekits-widget.zip artifacts
examples/widgets     Importable example widget packages
preinstalled-widgets.json App-bundled widget zip catalog source
scripts              Widget packaging and preinstall build scripts
docs                 Architecture and refactor notes
```

## Runtime Surfaces

The desktop app has two UI surfaces:

- Control center: the main `VibeKits` window for managing widgets, notes, settings, and reminders.
- Desktop overlays: separate Tauri windows opened on routes under `#/overlay/...`.

Overlay windows must be transparent, borderless, always-on-top, skipped from the taskbar, and independently closable. Flyover overlays are click-through and auto-close after the animation. Reminder and note overlays accept pointer input. Sticky note overlays can be dragged by a dedicated handle and closed through a native command.

## Widget UI Contributions

The detailed widget contribution design is in [Widget Contribution Architecture](./widget-contribution-architecture.md). The source-agnostic runtime target is in [Unified Widget Runtime](./unified-widget-runtime.md). The app packaging target is in [Preinstalled Widget Zip Architecture](./preinstalled-widget-zip-architecture.md). The external developer roadmap is in [External Widget DevKit Plan](./external-widget-devkit-plan.md). The generic prompt replacement plan is in [Generic Prompt Widgets Design](./generic-prompt-widgets-design.md). The short version: the SDK owns platform protocol only, widget packages own their own domain types and state, and the desktop host renders generic slots through one unified pipeline.

The host renders widget UI through contribution points instead of importing concrete widget screens. A widget contribution can provide:

- Dashboard hero content and metric cards.
- Settings sections.
- Sidebar tabs and their page content.
- Background components such as schedules.
- Browser-preview overlay instances.
- Desktop overlay route renderers for `#/overlay/...` windows.

The runtime contract lives in `packages/widget-sdk`, and the host registry lives in `apps/desktop/src/widgets/registry.tsx`. Maintained widget UI lives in independent package projects under `widgets/<widget-name>`; those packages build `.vibekits-widget.zip` artifacts and install through the same runtime path as third-party widgets. `ControlCenter.tsx` and `App.tsx` should only call registry helpers such as `resolveWidgets`, `renderSlot`, `getWidgetTabs`, and `renderWidgetOverlayRoute`.

Widget UI is registered through manifest contributions and module surfaces:

- `manifest.json`: widget identity, permissions, surfaces, and contributions.
- `dist/module.js`: exports `mount(context)` for `module` surfaces.
- `.vibekits-widget.zip`: installable package artifact.

This separation makes maintained widgets and external widgets use the same loading path: the host validates and owns records, while each widget package declares contribution descriptors keyed by its manifest ID. A maintained widget is organized like an external package:

```text
widgets/<widget-slug>
  package.json
  tsconfig.json
  manifest.json
  src/module.ts
  dist/module.js
```

The desktop app must not import concrete widget UI files. Maintained widgets are bundled as zip resources under `apps/desktop/src-tauri/resources/widgets/`, synchronized into the installed widget registry at startup, and then rendered through the same contribution pipeline as user-installed widgets.

Do not add source-specific helpers such as `getExternalDashboardCards` or `getBuiltInWidgetTabs`. Source-specific behavior belongs only in widget source adapters. The rest of the host should call generic slot functions such as `renderSlot("dashboard.card")`, `renderSlot("settings.section")`, and `renderOverlayRoute(route)`.

Desktop overlay routes use a namespaced shape: `#/overlay/widget/<widget-id>/<surface>/...`. Each widget owns its route segments through the contribution `overlay` hook; the host only parses the generic route.

Installed widget records come from manifests, and enabled state controls whether a contribution is visible. Preinstalled and user-installed widgets must not diverge into different feature tiers. External widgets can contribute dashboard surfaces, settings sections, nav tabs, background tasks, actions, and overlay routes through the same model as preinstalled widgets.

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
- Tauri runtime stores installed widget packages and widget data in the app data directory.
- Preinstalled widgets are copied from app-bundled zip resources into the same installed widget registry.
- Third-party widget calls must go through the restricted SDK and Tauri command layer.

## Rules Of Thumb

- New control-center screens go under `features/<feature>`.
- New widget UI goes into its own package and must be exposed through manifest contributions and supported surface renderers.
- New desktop widget windows should render through the widget contribution `overlay` hook and use helpers from `overlays`.
- New Tauri capabilities go through `lib/native.ts` first, then a narrow command in `src-tauri/src/commands.rs`.
- Do not add more behavior to `App.tsx` or `main.rs`; split first.
