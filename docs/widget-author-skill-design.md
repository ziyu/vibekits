# Working Kit Widget Author Skill Design

This document designs a Codex skill for helping external developers and other
AI agents create or modify Working Kit widget packages.

The skill is not for maintaining the Working Kit host app. It is for authoring
installable widget packages that can be imported by the app as folders or
`.wk-widget.zip` files.

## Skill Name

Recommended skill folder name:

```text
working-kit-widget-author
```

Recommended metadata:

```yaml
name: working-kit-widget-author
description: Create, modify, package, and validate Working Kit desktop widget packages for external developers. Use when building .wk-widget.zip packages, editing widget manifests, implementing module or iframe surfaces, adding dashboard/settings/tab/overlay/background/action contributions, or debugging a widget package. Do not use for modifying the Working Kit host app or preinstalled widget catalog.
```

## Audience

The skill is for:

- External widget developers.
- AI agents helping those developers.
- Maintainers editing a standalone widget package outside the Working Kit app.

The skill must assume the widget package may live in any repository, not inside
the Working Kit monorepo.

## Non-Goals

The skill must not:

- Modify `apps/desktop`.
- Modify `preinstalled-widgets.json`.
- Modify Tauri resources or app-bundled widget zips.
- Add or remove preinstalled widgets.
- Depend on the current Working Kit repository layout.
- Assume a specific package manager.
- Require the widget author to use TypeScript, React, Vite, or pnpm.

The skill can explain how to package a widget so the app can import it. It must
not manage the app's release-time preinstall list.

## Package Manager Policy

The skill must be package-manager agnostic.

When a package already has a lockfile or scripts, follow that package:

```text
package-lock.json -> npm
pnpm-lock.yaml    -> pnpm
yarn.lock         -> yarn
bun.lockb/bun.lock -> bun
```

If no package manager is obvious, ask the developer or use neutral wording:

```text
<pm> install
<pm> run build
<pm> run package:widget
```

The skill may create scripts in `package.json`, but should not require one
specific runner. The expected script names are stable; the command runner is
not:

```json
{
  "scripts": {
    "build": "...",
    "package:widget": "..."
  }
}
```

## Supported Widget Shape

A normal external widget package should contain:

```text
my-widget/
  package.json
  manifest.json
  src/
  dist/
  scripts/
```

Only runtime files need to be present in the final zip:

```text
my-widget.wk-widget.zip
  manifest.json
  dist/
  package.json       optional
  README.md          optional
```

The zip must not require:

- `node_modules`
- source files
- monorepo import paths
- host app code
- generated preinstall catalogs

## Manifest Contract

The skill should guide agents to author `manifest.json` first.

Required fields:

```json
{
  "schemaVersion": 1,
  "id": "com.example.my-widget",
  "name": "My Widget",
  "version": "1.0.0",
  "description": "Short widget description.",
  "author": "Author",
  "entry": "dist/module.js",
  "icon": "sparkles",
  "permissions": ["storage", "settings", "overlay"],
  "defaultWindow": {
    "kind": "overlay",
    "width": 360,
    "height": 180,
    "position": "bottom-right",
    "transparent": true,
    "clickThrough": false
  },
  "settingsSchema": {},
  "surfaces": {
    "main": {
      "entry": "dist/module.js",
      "renderer": "module"
    }
  },
  "contributions": [
    {
      "id": "dashboard",
      "slot": "dashboard.card",
      "label": "My Widget",
      "surface": "main"
    }
  ]
}
```

Allowed contribution slots:

```text
background
dashboard.hero
dashboard.card
overlay.route
settings.section
nav.tab
widget.action
```

Allowed permissions:

```text
storage
schedule
overlay
notification
settings
```

Supported renderer modes for external packages:

```text
module
iframe
```

## Module Surface Contract

For `renderer: "module"`, the built entry should export `mount(context)`:

```ts
export function mount(context) {
  const { container, runtime, widget, surface, contribution, route } = context;
  container.textContent = widget.name;
  return () => container.replaceChildren();
}
```

The skill should tell agents:

- `container` is the mount point.
- `runtime.storage` and `runtime.settings` are widget-scoped.
- `runtime.overlay.open(surface, options)` opens another widget surface.
- `runtime.window.closeCurrent()` closes the current desktop overlay window.
- `runtime.window.startDrag()` starts native dragging for desktop overlay
  windows.
- Only call capabilities declared in `manifest.permissions`.
- Keep widget-specific domain types inside the widget package.

## Iframe Surface Contract

For `renderer: "iframe"`, the entry is an HTML document. It can call the host
through the public bridge or SDK client when available.

The skill should prefer `iframe` when:

- The developer wants stronger isolation.
- The widget is mostly static HTML/CSS/JS.
- The widget should avoid running module JS directly in the host webview.

The skill should prefer `module` when:

- The widget needs direct mount lifecycle.
- The package is trusted by the user.
- The widget needs compact integration with host runtime services.

## Workflow: Create A New Widget

1. Ask for the widget purpose, desired surfaces, and package manager only when
   not inferable.
2. Create or update `manifest.json`.
3. Create source files for each surface.
4. Add `build` and `package:widget` scripts without assuming a specific package
   manager.
5. Build into `dist/`.
6. Zip runtime files into `<id>-<version>.wk-widget.zip`.
7. Validate the zip contents.
8. Validate the manifest.
9. Report the output zip path and the contributions it declares.

The skill should not ask the developer to modify the Working Kit app.

## Workflow: Modify An Existing Widget

1. Read `manifest.json`.
2. Inspect existing package scripts and lockfiles to infer the package manager.
3. Preserve stable identifiers unless the developer explicitly asks:
   - widget `id`
   - surface IDs
   - contribution IDs
   - storage/settings keys
4. Make the requested source and manifest edits.
5. Rebuild and repackage.
6. Validate the new zip.
7. Explain behavioral changes and any data migration risk.

## Validation Checklist

The skill should perform or recommend:

```text
<pm> install        if dependencies are missing
<pm> run build
<pm> run package:widget
unzip -t <zip>
```

Manifest validation should check:

- Valid DNS-like lowercase widget ID.
- Semver-like version.
- Safe relative `entry` and surface entries.
- Only supported permissions.
- Only supported contribution slots.
- Only supported renderer modes.
- Default and surface window sizes are positive.

Zip validation should check:

- `manifest.json` exists at package root or under one top-level folder.
- Every declared `entry` exists in the zip.
- The zip does not contain `node_modules`.
- The zip does not contain stale build artifacts unrelated to declared entries.
- The zip does not contain host app source files.

## Skill File Structure

Recommended skill implementation:

```text
working-kit-widget-author/
  SKILL.md
  references/
    package-contract.md
    module-surface.md
    iframe-surface.md
    validation.md
  assets/
    module-template/
      package.json
      manifest.json
      src/module.js
      scripts/package-widget.js
```

`SKILL.md` should stay concise and load references only when needed.

## Guardrails

The skill must refuse or redirect requests to:

- Add widget UI directly to the Working Kit host app.
- Modify the app's preinstalled widget catalog.
- Modify app resources or official bundled zips.
- Store widget-specific business types in shared SDK packages.
- Create native-code extensions for v1 widgets.

When the developer needs their widget to become an official preinstalled
Working Kit widget, the skill should produce a normal `.wk-widget.zip` and tell
them that app maintainers must handle preinstall packaging separately.

## Expected Result

After the skill runs on a create or modify task, the developer should have:

- A standalone widget package.
- A valid `manifest.json`.
- Built runtime assets in `dist/`.
- A `.wk-widget.zip` that can be imported through the Working Kit app.
- A concise validation summary.
