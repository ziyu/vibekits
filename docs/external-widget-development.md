# External Widget Development

This guide describes how to build a widget package for VibeKits without
modifying the host application.

External widgets are ordinary local packages. They can use any package manager,
any frontend toolchain, and either the `module` or `iframe` renderer. The final
artifact is a folder or `.vibekits-widget.zip` that contains `manifest.json`.

## Package Anatomy

A minimal widget package looks like this:

```text
my-widget/
  manifest.json
  README.md
  package.json
  src/
    module.js
```

A built widget package often looks like this:

```text
my-widget/
  manifest.json
  README.md
  package.json
  dist/
    module.js
    style.css
```

The host does not require a specific source layout. It only reads the manifest
and the files referenced by the manifest.

Standalone starters live in:

```text
examples/external-widgets/
```

## Manifest

Every package must include `manifest.json` at the package root.

```json
{
  "schemaVersion": 1,
  "id": "com.example.my-widget",
  "name": "My Widget",
  "version": "1.0.0",
  "description": "A small useful desktop widget.",
  "author": "Widget Author",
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
    },
    "overlay": {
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
    },
    {
      "id": "open-overlay",
      "slot": "widget.action",
      "label": "Open overlay",
      "surface": "overlay"
    }
  ]
}
```

See [Widget Manifest Schema v1](./widget-manifest-schema-v1.md) for the full
field reference.

## Renderers

### Module Renderer

A module surface is an ES module that exports `mount(context)` or a default
function.

```js
export function mount(context) {
  const { container, runtime, surface } = context;
  const root = document.createElement("div");
  root.textContent = `Mounted surface: ${surface.id}`;
  container.replaceChildren(root);

  runtime.storage.set("lastMountedAt", new Date().toISOString());

  return () => root.remove();
}
```

The module renderer is the recommended mode for widgets that want direct access
to the unified runtime object.

### Iframe Renderer

An iframe surface is an HTML file. It is useful for simple HTML widgets or
projects that prefer browser isolation.

```html
<!doctype html>
<html>
  <body>
    <main>My iframe widget</main>
  </body>
</html>
```

The iframe bridge is intentionally more constrained than the module runtime.
Use `module` when you need first-class runtime calls.

## Contributions

Widgets contribute UI through generic slots. The host decides where each slot is
rendered.

Supported slots:

- `background`
- `dashboard.hero`
- `dashboard.card`
- `overlay.route`
- `settings.section`
- `nav.tab`
- `widget.action`

Each contribution points to a named surface:

```json
{
  "id": "settings",
  "slot": "settings.section",
  "label": "My Widget",
  "surface": "settings"
}
```

The surface must exist in `surfaces`, except for implicit `main` and `entry`
surfaces.

## Permissions

Widgets must declare the capabilities they use:

- `storage`
- `settings`
- `overlay`
- `window`
- `notification`
- `schedule`

Runtime calls without the matching permission should be treated as host
rejections. See [Widget Runtime API v1](./widget-runtime-api-v1.md).

`window` is intentionally separate from `overlay`: `overlay` creates or manages
widget overlay surfaces, while `window` controls the current surface window
itself, such as closing, native dragging, reading position, or resizing. Window
operations must remain scoped to the caller's current widget window.

## Build

VibeKits does not prescribe a build system. Use your own package manager and
toolchain.

```text
<pm> install
<pm> run build
```

If your package does not need a build step, point manifest entries directly at
the files you want to ship.

## CLI

The widget CLI is published as `@vibekits/widget-tools` and exposes the
`vibekits-widget` binary.

Run it without installing:

```text
npm exec --package @vibekits/widget-tools -- vibekits-widget validate .
pnpm dlx @vibekits/widget-tools validate .
yarn dlx @vibekits/widget-tools validate .
bunx @vibekits/widget-tools validate .
```

Or install it in a widget package:

```text
<pm> add -D @vibekits/widget-tools
vibekits-widget validate .
```

## Validate

Validate the package before installing it:

```text
vibekits-widget validate .
```

Validation checks:

- manifest shape
- unsupported permissions
- unsupported contribution slots
- unsafe paths
- declared entry files
- contribution surface references

## Package

Create a zip:

```text
vibekits-widget package . --out dist/widgets
```

The package command uses a pure Node.js zip implementation and does not require
system `zip` or `unzip` commands.

This creates:

```text
dist/widgets/<manifest.id>-<manifest.version>.vibekits-widget.zip
```

The package command includes:

- `manifest.json`
- declared entry files
- `dist/` when present
- `README.md` when present
- `package.json` when present

It excludes source files and lockfiles by default unless explicitly requested.

## Inspect

Inspect a zip before sharing it:

```text
vibekits-widget inspect dist/widgets/com.example.my-widget-1.0.0.vibekits-widget.zip
```

Inspect prints:

- id, name, version
- permissions
- surfaces
- contributions
- file count
- validation errors

Add `--json` to `validate`, `package`, `inspect`, or `init` when calling the CLI
from CI, scripts, or AI-agent skills.

## Install For Testing

In the app, install either:

- the package folder containing `manifest.json`
- the generated `.vibekits-widget.zip`

Folder installation is useful while developing. Zip installation is useful for
testing what other users will receive.

For folder-installed and zip-installed local widgets, the widget manager keeps
the original source path. Use the reload action after changing local files to
copy the package into the app data directory again without opening the file
picker.

## Debugging Checklist

If a widget installs but renders blank:

1. Run `vibekits-widget validate .`.
2. Run `vibekits-widget inspect <zip>`.
3. Confirm every manifest `entry` exists in the zip.
4. Confirm every contribution references an existing surface.
5. Confirm a module surface exports `mount(context)` or `default(context)`.
6. Confirm the widget declared every permission it calls.
7. Try folder installation to remove zip packaging from the problem.

## Security Model

External widget v1 packages are local packages. They are not remote-store
extensions and they must not ship native code. The host only grants the runtime
capabilities declared in the manifest.

The SDK and manifest define platform protocol only. Widget-specific business
types, settings models, and UI state belong inside the widget package.
