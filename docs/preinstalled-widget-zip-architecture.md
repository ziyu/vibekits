# Preinstalled Widget Zip Architecture

This document defines the next architecture step: VibeKits should stop
treating "built-in widgets" as host-compiled UI modules. All widgets, including
the ones that ship with the app, should be normal widget packages installed
from `.vibekits-widget.zip` archives.

The app may still ship a default set of widgets. That default set is
"preinstalled", not "built-in". A preinstalled widget is just a widget zip that
is bundled into the app during packaging and synchronized into the local widget
registry at runtime.

## Goal

The desktop host must have one widget implementation path:

```text
widget package
  manifest.json
  dist/*
  .vibekits-widget.zip
    |
    v
installed widget registry
    |
    v
unified contribution renderer
```

This applies to:

- Widgets downloaded or imported by the user.
- Widgets developed locally from a package folder.
- Widgets that VibeKits ships by default.

The host runtime should not know whether a widget originally came from the app
bundle, a local folder, or a user-selected zip once it has an install record.

## Non-Negotiable Rules

- No widget UI may be imported directly by `apps/desktop`.
- No app screen may import a concrete widget package.
- No `widgets/builtin` aggregate package should be needed by the desktop host.
- No `react-module` renderer should be required for shipped widgets.
- Every shipped widget must be buildable, testable, and packageable as an
  independent widget project.
- Every shipped widget must install through the same manifest validation,
  package extraction, registry, permission, storage, surface, and contribution
  code path as a third-party widget.
- The only special behavior for shipped widgets is the source of the zip file:
  it is embedded into the app bundle instead of selected by the user.

## Terminology

### Widget Package

A developer-owned project with its own package manager setup:

```text
widgets/flight-prompt
  package.json
  pnpm-lock.yaml
  tsconfig.json
  manifest.json
  src/
  scripts/
  dist/
```

The package can use TypeScript, React, Vite, vanilla DOM, or another frontend
toolchain as long as it emits supported widget surfaces.

### Widget Zip

The installable artifact:

```text
com.vibekits.flight-prompt-1.0.0.vibekits-widget.zip
  manifest.json
  dist/
    surface.js
    surface.css
```

The zip should contain runtime assets only, plus optional docs or type files
when useful. It must not rely on source files, node_modules, or monorepo import
paths at runtime.

### Preinstalled Widget

A widget zip included in the desktop app resources during app packaging.

Preinstalled does not mean compiled into the host. It means "available for the
host to install from an embedded zip".

## Runtime Model

At runtime there is one registry:

```ts
interface WidgetInstallRecord {
  manifest: WidgetManifest;
  source: "local-folder" | "local-zip" | "preinstalled-zip";
  enabled: boolean;
  installedAt: string;
  packageHash: string;
  preinstalled?: {
    bundleId: string;
    bundledVersion: string;
    resourcePath: string;
  };
}
```

The exact fields can evolve, but the important point is that a preinstalled
widget still becomes an install record. UI rendering must read install records,
not app imports.

## App Packaging Model

The app build has a preinstall catalog:

```json
{
  "widgets": [
    {
      "id": "com.vibekits.flight-prompt",
      "package": "../../widgets/flight-prompt",
      "artifact": "../../dist/widgets/com.vibekits.flight-prompt-1.0.0.vibekits-widget.zip"
    },
    {
      "id": "com.vibekits.hydration",
      "package": "../../widgets/hydration",
      "artifact": "../../dist/widgets/com.vibekits.hydration-1.0.0.vibekits-widget.zip"
    }
  ]
}
```

The build script performs:

```text
for each catalog entry:
  pnpm --dir <widget package> install
  pnpm --dir <widget package> build
  pnpm --dir <widget package> package:widget
  validate zip
  copy zip into apps/desktop/src-tauri/resources/widgets/
  write resource manifest with id, version, hash, filename
```

Tauri then includes the resource directory in the desktop bundle.

## Startup Synchronization

On app startup, before the control center renders widget contributions, the
desktop runtime synchronizes embedded widget zips:

```text
read app resource widget catalog
read local widget registry

for each embedded widget zip:
  read manifest from zip
  validate manifest
  compute package hash
  find existing install record by manifest.id

  if no record:
    install zip into app data plugins/<safe-id>
    create record with source = "preinstalled-zip"
    enabled = manifest default or true

  if record exists and source is preinstalled-zip:
    if package hash changed:
      replace plugin package files
      preserve enabled state
      preserve widget data/settings
      update manifest/version/hash

  if record exists and source is local-zip or local-folder:
    do not overwrite user-installed package automatically
    mark conflict for settings UI if ids collide

for each preinstalled record no longer present in bundle:
  mark as unavailable or uninstall package files
  preserve data until explicit cleanup/migration policy runs
```

This keeps app updates deterministic while protecting user data.

## User Semantics

Preinstalled widgets are normal widgets from the user's point of view:

- They can be enabled or disabled.
- They contribute dashboard cards, tabs, settings, actions, background tasks,
  and overlays through the same slots as external widgets.
- They store settings and data in the same per-widget namespace.

Uninstall behavior is a product decision:

- MVP recommendation: preinstalled widgets can be disabled but not permanently
  removed from the bundle.
- Later: allow "hide/uninstall" by writing a tombstone record; a reset action
  can restore bundled widgets.

## Developer Workflow

Every widget, including VibeKits maintained widgets, should support the same
commands:

```sh
pnpm install
pnpm build
pnpm test
pnpm package:widget
```

Recommended package structure:

```text
widgets/<widget-slug>
  package.json
  pnpm-lock.yaml
  manifest.json
  src/
    main.ts
    settings.ts
    overlay.ts
  scripts/
    package-widget.mjs
  dist/
```

Manifest surfaces point at built assets:

```json
{
  "surfaces": {
    "main": {
      "entry": "dist/main.js",
      "renderer": "module"
    },
    "settings": {
      "entry": "dist/settings.js",
      "renderer": "module"
    },
    "toast": {
      "entry": "dist/toast.html",
      "renderer": "iframe"
    }
  }
}
```

The widget may choose renderer mode per surface:

- `module`: trusted package JS mounted with `mount(context)`.
- `iframe`: sandboxed HTML surface using the host bridge.

Framework-specific source code is a package concern. The host only sees the
built surface files declared in `manifest.json`.

## Current Widget Migration Plan

The current maintained widgets should move from host-compiled packages to
installable packages:

```text
widgets/flight-prompt
widgets/hydration
widgets/standup
widgets/sticky-notes
```

For each widget:

1. Add or keep a standalone `package.json`.
2. Add `manifest.json` with all surfaces and contributions.
3. Move package-owned domain types into that package.
4. Build surfaces into `dist/`.
5. Add `package:widget` script that writes a `.vibekits-widget.zip`.
6. Verify the zip installs through the existing installer.
7. Add the zip to the preinstalled widget catalog.
8. Remove direct desktop imports of that widget.

After all four are migrated:

1. Delete `widgets/builtin`.
2. Remove `@vibekits/builtin-widgets` from `apps/desktop`.
3. Remove the bundled React source adapter.
4. Remove `react-module` from the normal runtime path.
5. Keep only installed/preinstalled package resolution.

## Host Refactor Target

The desktop startup should look like:

```text
app boot
  syncPreinstalledWidgetZips()
  listInstalledWidgets()
  resolveWidgetContributions()
  render slots
```

The app UI should not call anything named around built-ins:

```text
Forbidden:
  builtInWidgetRecords
  builtInWidgetModules
  resolveBundledWidgets
  @vibekits/builtin-widgets

Target:
  listInstalledWidgets()
  syncPreinstalledWidgets()
  resolveInstalledWidgets()
  renderSlot(...)
```

There can still be source-specific installer code, but it lives below the
registry boundary:

```text
install_widget_from_path(path)
install_widget_from_embedded_resource(resource)
sync_preinstalled_widgets()
```

All of those functions write the same kind of install record.

## Data And Upgrade Policy

Widget package files and widget data must be separate:

```text
app data/
  plugins/
    com.vibekits.flight-prompt/
      manifest.json
      dist/
  widget-data/
    com.vibekits.flight-prompt.json
```

Replacing a preinstalled package on app update must not delete `widget-data`.

Upgrade rules:

- If `id` is unchanged and package hash changes, replace package files.
- If `version` increases, replace package files and keep data.
- If `version` decreases, replace only when the embedded app build explicitly
  allows downgrade.
- If manifest permissions expand, require an approval policy before enabling
  the new version automatically.
- If manifest permissions shrink, update normally.

## Security Model

Preinstalled zips are trusted because they ship with the signed app bundle.
External zips are user-trusted local packages.

The installer still validates every package:

- Manifest schema.
- Safe relative entries.
- Known renderer modes.
- Known contribution slots.
- Declared permissions.
- Package files do not escape the install directory.

Future hardening:

- Store package hash in the registry.
- Sign official widget zips before embedding.
- Verify signatures for remote or marketplace widgets.
- Add permission-change review during updates.

## Build Outputs

Recommended generated locations:

```text
dist/widgets/
  com.vibekits.flight-prompt-1.0.0.vibekits-widget.zip
  com.vibekits.hydration-1.0.0.vibekits-widget.zip

apps/desktop/src-tauri/resources/widgets/
  widget-catalog.json
  com.vibekits.flight-prompt-1.0.0.vibekits-widget.zip
  com.vibekits.hydration-1.0.0.vibekits-widget.zip
```

`dist/widgets` is a local build output. The Tauri resource directory may either
be generated during build or committed only if release packaging requires a
checked-in resource set. The preferred long-term path is generated resources
with deterministic CI packaging.

## Open Decisions

- Whether preinstalled widgets can be permanently removed by the user or only
  disabled.
- Whether official preinstalled widgets should use `module`, `iframe`, or a mix
  per surface.
- Whether `module` mode should require package signatures before remote
  marketplace distribution.
- Whether app startup should block on preinstalled sync or render immediately
  and refresh when sync completes.
- Whether package install records should store `packageHash` only or a richer
  lockfile-style metadata block.

## Implementation Phases

### Phase 1: Packaging Contract

- Define widget package template.
- Add `package:widget` to all maintained widgets.
- Add zip validation tests.
- Keep current runtime while package artifacts are created.

### Phase 2: Preinstalled Sync

- Add Tauri resource widget catalog.
- Add `sync_preinstalled_widgets` command or startup hook.
- Copy bundled zips into app data through the same installer logic.
- Preserve enabled state and data across app updates.

### Phase 3: Remove Built-In Source

- Remove `widgets/builtin`.
- Remove desktop imports of maintained widget React modules.
- Remove bundled source adapter.
- Resolve all widgets from install records.

### Phase 4: Cleanup And Hardening

- Add package hashes to registry.
- Add conflict UI for id collisions.
- Add permission-change update policy.
- Add official zip signing hooks.
