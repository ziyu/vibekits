# Validation

Run validation after every create or modify task.

## Required Loop

```text
working-kit-widget validate . --json
working-kit-widget package . --out dist/widgets --json
working-kit-widget inspect <zip> --json
```

If the package has a build script, run it before packaging:

```text
<pm> run build
```

## Package Manager Commands

Use existing lockfiles:

```text
package-lock.json -> npm
pnpm-lock.yaml    -> pnpm
yarn.lock         -> yarn
bun.lock/bun.lockb -> bun
```

If `working-kit-widget` is not installed:

```text
npm exec --package @working-kit/widget-tools -- working-kit-widget validate . --json
pnpm dlx @working-kit/widget-tools validate . --json
yarn dlx @working-kit/widget-tools validate . --json
bunx @working-kit/widget-tools validate . --json
```

If package registry access is unavailable but a local `working-kit-widget`
binary or local `@working-kit/widget-tools` package path is provided, use the
local tool. Keep the same command shape:

```text
<local-binary> validate . --json
<local-binary> package . --out dist/widgets --json
<local-binary> inspect <zip> --json
```

## Common Errors

`declared entry does not exist`

: Create the file or update the manifest entry path.

`contribution references an unknown surface`

: Add the surface to `manifest.surfaces` or update the contribution surface id.

`unsupported permission`

: Remove the permission or use only supported runtime capabilities.

`unsupported contribution slot`

: Use one of the supported slots from `package-contract.md`.

`zip contains node_modules`

: Repackage with `working-kit-widget package`; do not include dependency folders.

## Final Report

Report:

- output zip path
- whether validate and inspect passed
- widget id and version
- surfaces
- contributions
- permissions
- compatibility risks if ids or storage/settings keys changed
