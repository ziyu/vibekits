# External Widget Examples

External widgets are ordinary local package folders. They do not live in the
Working Kit monorepo at runtime and must not depend on private app components.

The desktop app imports either:

- a folder that contains `manifest.json` at its root
- a `.wk-widget.zip` that contains `manifest.json` at its root
- a `.wk-widget.zip` with one top-level folder whose root contains `manifest.json`

The current installer validates the manifest, copies the full package into the
app data directory, stores an install record, and lets the user enable, disable,
or uninstall it from the widget manager.

Supported surface renderers:

- `iframe`: sandboxed HTML document, using `window.__WIDGET_HOST__` or the SDK client bridge
- `module`: zip-installed ES module that exports `mount(context)` and receives the unified runtime directly
- `react-module`: bundled/internal React package contribution, used when the module is compiled with the app

## Package Checklist

Every external widget package should include:

- `manifest.json`: id, name, version, entry, permissions, default window, settings schema
- optional `surfaces`: named entry files that contributions render
- optional `contributions`: generic host slots such as `dashboard.card`, `settings.section`, `nav.tab`, `overlay.route`, and `widget.action`
- an entry file referenced by `manifest.entry`
- any local assets needed by that entry file
- an optional `README.md` for humans

Example package command from this repository root:

```sh
mkdir -p dist/widgets
cd examples/widgets
zip -r ../../dist/widgets/com.example.breath-break-1.0.0.wk-widget.zip breath-break
cd module-focus-pulse
pnpm install --ignore-workspace
pnpm package:widget
```
