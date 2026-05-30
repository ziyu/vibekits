# Structure Refactor Plan

This refactor is about reducing file size and making the project easier to extend before more widget behavior is added.

## Goals

- Keep the existing MVP behavior unchanged.
- Split the large React app into route, feature, overlay, hook, and UI modules.
- Split the Rust backend into command, registry, storage, tray, and windowing modules.
- Keep imports boring and explicit; no new framework or build tool.
- Preserve the current `pnpm` workspace and Tauri app layout.

## Frontend Steps

1. Move shared domain types and constants out of `App.tsx`.
2. Move localStorage helpers and overlay route parsing into hooks/lib modules.
3. Move control-center screens into `features/dashboard`, `features/widgets`, `features/notes`, and `features/settings`.
4. Move desktop overlay windows into `overlays`.
5. Keep `App.tsx` as the small router between the control center and overlays.
6. Split CSS into `styles/base.css`, `styles/control-center.css`, and `styles/overlays.css`.

## Rust Steps

1. Move registry and package install code into `plugins.rs`.
2. Move data directory and widget JSON helpers into `storage.rs`.
3. Move overlay window commands and helpers into `windowing.rs`.
4. Move tray setup into `tray.rs`.
5. Keep `main.rs` focused on builder setup and command registration.

## Acceptance Checks

- `corepack pnpm test`
- `corepack pnpm build`
- `cargo check`
- Desktop behavior remains: flyover transparent and auto-closes, reminders are separate windows, notes detach to always-on-top windows with drag and close controls.
