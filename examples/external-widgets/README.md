# External Widget Starters

These starters model standalone widget packages. They should work outside this
repository and should not import host app code.

Available starters:

- `starter-module-js`: ES module widget with dashboard, settings, and overlay contributions.
- `starter-iframe`: HTML iframe widget with a dashboard contribution.

Use your package manager:

```text
<pm> install
<pm> run build
<pm> run validate:widget
<pm> run package:widget
```

From this repository, the same flow can be verified with:

```text
pnpm widget validate examples/external-widgets/starter-module-js
pnpm widget package examples/external-widgets/starter-module-js --out dist/widgets
pnpm widget inspect dist/widgets/com.example.starter-module-js-1.0.0.vibekits-widget.zip
```

See [External Widget Development](../../docs/external-widget-development.md)
for the full authoring guide.
