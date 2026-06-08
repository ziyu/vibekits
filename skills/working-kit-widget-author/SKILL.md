---
name: working-kit-widget-author
description: Create, modify, validate, package, and debug Working Kit desktop widget packages. Use when authoring .wk-widget.zip packages, editing manifest.json, implementing module or iframe surfaces, adding dashboard/settings/tab/overlay/background/action contributions, or fixing widget package validation errors.
---

# Working Kit Widget Author

Work from this mental model:

```text
widget package in, .wk-widget.zip out
```

## Start

Classify the target before editing:

- `manifest.json` in the current directory: use the current directory as the widget package.
- One obvious child directory contains `manifest.json`: use that child.
- Multiple candidate widget packages: use the one named by the user, otherwise ask for the target directory.
- No widget package and the user wants a new widget: create a new package directory.

Infer package manager from lockfiles when commands are needed:

```text
package-lock.json -> npm
pnpm-lock.yaml    -> pnpm
yarn.lock         -> yarn
bun.lock/bun.lockb -> bun
```

## Create

1. Choose `module` or `iframe`.
2. Prefer `working-kit-widget init <dir> --renderer module|iframe` when the CLI is available.
3. Define surfaces, contributions, and permissions in `manifest.json`.
4. Implement each declared entry file.
5. Add or adjust package scripts only when useful for the package.
6. Build if the package has a build step.
7. Run validate, package, and inspect with `--json`.

## Modify

1. Read `manifest.json` first.
2. Inspect existing entry files and package scripts.
3. Preserve widget id, surface ids, contribution ids, and storage/settings keys unless the user explicitly asks to change them.
4. Edit source and manifest together so declared surfaces have real entry files.
5. Build if needed.
6. Run validate, package, and inspect with `--json`.
7. Report the zip path, surfaces, contributions, permissions, and any compatibility risk.

## CLI

Use `working-kit-widget` as the validation and packaging source of truth:

```text
working-kit-widget validate . --json
working-kit-widget package . --out dist/widgets --json
working-kit-widget inspect <zip> --json
```

If the binary is missing, use or suggest the package-manager equivalent:

```text
npm exec --package @working-kit/widget-tools -- working-kit-widget validate . --json
pnpm dlx @working-kit/widget-tools validate . --json
yarn dlx @working-kit/widget-tools validate . --json
bunx @working-kit/widget-tools validate . --json
```

If a local `working-kit-widget` binary or local `@working-kit/widget-tools`
package path is provided, use that local tool instead of assuming the package is
available from a registry.

## References

Load only what is needed:

- `references/package-contract.md`: manifest fields, permissions, surfaces, contributions, window defaults.
- `references/runtime-api.md`: module/iframe surface patterns and runtime calls.
- `references/validation.md`: validation loop, common CLI failures, package manager command selection.

## Guardrails

- Do not hand-roll zip packaging.
- Do not skip validate or inspect.
- Do not declare unused permissions.
- Do not call runtime capabilities that are not declared in `manifest.permissions`.
- Do not overwrite existing files before identifying the target package.
- Do not put `node_modules` in the zip.
