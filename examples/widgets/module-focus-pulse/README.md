# Module Focus Pulse

This is an external widget package that uses the `module` surface renderer. It
is a standalone pnpm/TypeScript project, the same shape an outside developer
would use outside the Working Kit monorepo.

The package contributes:

- `dashboard.card`: compact focus card
- `nav.tab`: full tab page
- `settings.section`: local target-minute setting
- `overlay.route`: floating overlay surface
- `widget.action`: quick action that opens the overlay

## Development

```sh
pnpm install --ignore-workspace
pnpm build
pnpm package:widget
```

When this directory is copied outside the Working Kit repository, plain
`pnpm install` is enough. The `--ignore-workspace` flag is only needed while
the example lives under this repo's parent workspace.

The package script emits:

```txt
../../../dist/widgets/com.example.module-focus-pulse-1.0.0.wk-widget.zip
```

The UI source is `src/module.ts`. It compiles to `dist/module.js`, and the
manifest points all `module` surfaces at that built file.

The module surface contract is:

```js
export function mount(context) {
  // context.container, context.runtime, context.widget, context.surface
}
```

Module surfaces receive the same capability-oriented runtime as built-in
widgets. Calls are still checked against `manifest.json` permissions.
