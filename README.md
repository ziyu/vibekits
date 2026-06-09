# VibeKits

VibeKits is a cross-platform desktop widget platform for office workers. The MVP uses a lightweight monorepo with Tauri, React, TypeScript, and Rust.

## Workspace

- `apps/desktop`: Tauri desktop host and React control center.
- `packages/shared`: widget manifest schema, shared types, and validation helpers.
- `packages/widget-sdk`: restricted SDK for third-party widgets.
- `packages/widget-tools`: CLI for validating, packaging, inspecting, and scaffolding widget packages.
- `widgets/*`: maintained widget packages, installed into the app from zip bundles.
- `examples/widgets`: local widget package examples.
- `examples/external-widgets`: standalone external widget starters.
- `docs/external-widget-development.md`: external widget authoring guide.
- `docs/release.md`: release surfaces, gates, and publishing flow.

## Scripts

```bash
pnpm install
pnpm build:web
pnpm test
pnpm widget validate examples/widgets/module-focus-pulse
pnpm tauri:dev
```

The web control center works in a browser for fast iteration. Native-only features such as tray, autostart, native notifications, transparent overlay windows, and path-based widget installation are wired through Tauri commands and plugins.

## Desktop widgets

The browser preview at `pnpm dev` only previews the control center and widget routes. Real desktop behavior requires the native shell:

```bash
pnpm tauri:dev
```

In the Tauri app:

- Click `飞一次` to open a transparent, always-on-top, click-through flyover window that passes in front of the currently active app.
- Open `便签`, then click the small sticky-note button on a note to detach it into its own always-on-top desktop note window.
