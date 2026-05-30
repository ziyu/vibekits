# Working Kit Architecture

Working Kit is a desktop widget platform built as a small monorepo. The repo should stay easy to navigate while keeping clear boundaries between the desktop shell, widget SDK contracts, built-in widget definitions, and example third-party widgets.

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
  src-tauri
    src
      commands.rs    Tauri command registration surface
      plugins.rs     Local widget install registry and manifest validation
      storage.rs     Local app data and widget data isolation
      tray.rs        System tray setup
      windowing.rs   Desktop overlay window creation and window controls

packages/shared      Manifest schema, shared types, validation helpers
packages/widget-sdk  Restricted SDK used by third-party widgets
widgets/builtin      Built-in widget manifests and default settings
examples/widgets     Importable example widget packages
docs                 Architecture and refactor notes
```

## Runtime Surfaces

The desktop app has two UI surfaces:

- Control center: the main `Working Kit` window for managing widgets, notes, settings, and reminders.
- Desktop overlays: separate Tauri windows opened on routes under `#/overlay/...`.

Overlay windows must be transparent, borderless, always-on-top, skipped from the taskbar, and independently closable. Flyover overlays are click-through and auto-close after the animation. Reminder and note overlays accept pointer input. Sticky note overlays can be dragged by a dedicated handle and closed through a native command.

## Frontend Boundaries

- `app/` owns route selection and decides whether to render the control center or an overlay.
- `features/` owns normal product screens inside the control center.
- `overlays/` owns UI rendered in separate Tauri desktop windows.
- `hooks/` owns reusable stateful logic such as localStorage persistence and overlay route parsing.
- `lib/native.ts` is the only place React code should call Tauri commands or plugins directly.
- `lib/reminders.ts` stays pure and testable.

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
- Built-in widgets use the same manifest shape as installed widgets, but are shipped from `widgets/builtin`.
- Third-party widget calls must go through the restricted SDK and Tauri command layer.

## Rules Of Thumb

- New control-center screens go under `features/<feature>`.
- New desktop widget windows go under `overlays`.
- New Tauri capabilities go through `lib/native.ts` first, then a narrow command in `src-tauri/src/commands.rs`.
- Do not add more behavior to `App.tsx` or `main.rs`; split first.
