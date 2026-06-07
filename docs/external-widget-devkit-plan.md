# External Widget DevKit Plan

This document plans the work required before Working Kit can be comfortably
used by external widget developers.

The current platform can install and run external widget packages, but the
developer experience is still a technical preview. The goal of the DevKit is to
turn the runtime contract into a stable, documented, tool-supported workflow.

## Current Readiness

Working Kit already has important runtime foundations:

- Folder and `.wk-widget.zip` installation.
- Manifest-driven surfaces and contributions.
- `module` and `iframe` renderers.
- Widget-scoped runtime capabilities:
  - `storage`
  - `settings`
  - `overlay`
  - `notification`
  - `schedule`
  - `window`
- Dashboard, settings, tab, overlay, background, and action contribution slots.
- Official maintained widgets now run through zip installation instead of
  host-compiled UI modules.

This is enough for internal dogfooding and technical preview packages.

It is not yet enough for a polished external developer platform.

## Goals

The external DevKit should let a developer:

1. Create a new widget package from a starter template.
2. Choose their own package manager and frontend toolchain.
3. Implement `module` or `iframe` surfaces.
4. Validate `manifest.json` without launching the app.
5. Build runtime assets into `dist/`.
6. Package a `.wk-widget.zip` deterministically.
7. Inspect zip contents and declared contributions.
8. Install the zip or folder into Working Kit for testing.
9. Debug common permission, manifest, and surface-loading failures.

The DevKit should also give AI agents stable commands and references so they do
not invent project-specific shortcuts.

## Non-Goals

The external DevKit must not:

- Modify the Working Kit host app.
- Modify `preinstalled-widgets.json`.
- Modify app-bundled resource zips.
- Assume a widget package lives in the Working Kit monorepo.
- Require pnpm, npm, yarn, bun, TypeScript, React, or Vite.
- Require external developers to use official maintained widget package layout.

Official preinstalled widgets are a release engineering concern. External
widget authoring is a package authoring concern.

## DevKit Components

### 1. Stable Public Docs

Add a developer-facing guide:

```text
docs/external-widget-development.md
```

It should cover:

- Package anatomy.
- Manifest fields.
- Contribution slots.
- Permission model.
- `module` renderer lifecycle.
- `iframe` renderer bridge.
- Runtime API examples.
- Build and zip expectations.
- Debugging checklist.
- Security/trust model.

This document should be written for someone outside the repository.

### 2. Public Schema Reference

Add a concise schema reference:

```text
docs/widget-manifest-schema-v1.md
```

It should define:

- Required fields.
- Optional fields.
- Allowed contribution slots.
- Allowed permissions.
- Allowed renderer values.
- Window defaults.
- Safe path constraints.
- Versioning expectations for `schemaVersion`.

The shared TypeScript validator can stay in `packages/shared`, but external
developers need a readable reference.

### 3. Runtime API Reference

Add:

```text
docs/widget-runtime-api-v1.md
```

It should document:

- `runtime.storage`
- `runtime.settings`
- `runtime.overlay`
- `runtime.schedule`
- `runtime.notification`
- `runtime.window`
- `runtime.events`
- `runtime.logger`
- `WidgetModuleMountContext`

Each capability should list:

- Required manifest permission.
- Methods.
- Minimal examples.
- Common errors.

### 4. Widget Tools Package

Create a package or CLI area:

```text
packages/widget-tools
```

Recommended command:

```text
working-kit-widget
```

Initial commands:

```text
working-kit-widget validate <package-or-manifest>
working-kit-widget package <package-dir> --out <dir>
working-kit-widget inspect <zip>
working-kit-widget init <dir> --renderer module|iframe
```

The CLI should be package-manager agnostic. It should not run install/build by
default; it should validate and package what is already present. If it offers
helpers for scripts, it should print neutral suggestions:

```text
Use your package manager to run:
  <pm> run build
```

#### `validate`

Checks:

- Manifest schema.
- Safe relative paths.
- Supported permissions.
- Supported contribution slots.
- Supported renderer modes.
- Declared entries exist.
- Contribution surfaces exist.

#### `package`

Creates:

```text
<manifest.id>-<manifest.version>.wk-widget.zip
```

Rules:

- Include `manifest.json`.
- Include declared runtime entry files.
- Include `dist/` by default.
- Optionally include `README.md` and `package.json`.
- Exclude `node_modules`.
- Exclude source files unless explicitly requested.
- Exclude lockfiles by default unless explicitly requested.

#### `inspect`

Prints:

- ID/name/version.
- Permissions.
- Surfaces and renderers.
- Contributions.
- Zip file list summary.
- Missing or suspicious entries.

#### `init`

Creates a minimal package skeleton. It should support JS-first defaults and not
force TypeScript:

```text
my-widget/
  package.json
  manifest.json
  src/
  scripts/
```

Optional flags can add TypeScript or bundler-specific files, but the default
should remain toolchain-light.

### 5. Starter Templates

Add examples that do not depend on the Working Kit monorepo:

```text
examples/external-widgets/
  starter-module-js/
  starter-iframe/
  starter-module-typescript/
```

The examples should avoid `workspace:*` and `link:` dependencies.

Each starter should include:

- `manifest.json`
- source files
- `package.json`
- package script
- expected zip output

The package manager command in docs should be written as `<pm>` unless a
specific starter intentionally demonstrates one package manager.

### 6. SDK Publishing Plan

`@working-kit/widget-sdk` needs a public-consumable path.

Options:

1. Publish to npm.
2. Provide a generated `types/widget-sdk.d.ts` in starter templates.
3. Provide CDN-free local type references in templates.

Recommended path:

- Keep runtime protocol small.
- Publish `@working-kit/widget-sdk` once API v1 is stable.
- For early previews, templates can include local ambient types so developers
  are not blocked by package publishing.

The SDK package should expose types and helpers only. It should not contain
widget-specific business models.

### 7. App-Side Developer Mode

The app should offer a better folder-install development loop:

- Install from folder.
- Reload installed widget package.
- Show manifest validation errors.
- Show surface loading errors.
- Show permission rejection errors.
- Show widget logs where feasible.

This does not need hot module reload in the first version, but there should be
a clear "reload widget" workflow.

## Package Manager Agnosticism

The DevKit should infer package managers by files:

```text
package-lock.json -> npm
pnpm-lock.yaml    -> pnpm
yarn.lock         -> yarn
bun.lockb/bun.lock -> bun
```

If no lockfile exists, tools and docs should not assume one.

The CLI should be runnable through multiple package managers when published:

```text
npx working-kit-widget validate .
pnpm dlx working-kit-widget validate .
yarn dlx working-kit-widget validate .
bunx working-kit-widget validate .
```

Internally, validation and packaging should be plain Node scripts with minimal
dependencies.

## Relationship To The Skill

The future `working-kit-widget-author` skill should be a thin procedural layer
over this DevKit.

The skill should:

- Read the external widget docs.
- Use `working-kit-widget validate`.
- Use `working-kit-widget package`.
- Respect the package's existing package manager.
- Create or edit only the widget package.

The skill should not encode private app release workflows, modify preinstalled
catalogs, or rely on this repository's maintained widget packages.

## Implementation Phases

### Phase 1: Documentation

- Add `external-widget-development.md`.
- Add `widget-manifest-schema-v1.md`.
- Add `widget-runtime-api-v1.md`.
- Update examples README to point at the external docs.

### Phase 2: Tools

- Create `packages/widget-tools`.
- Implement `validate`.
- Implement `inspect`.
- Implement `package`.
- Add tests for manifest and zip validation.

### Phase 3: Starters

- Add `starter-module-js`.
- Add `starter-iframe`.
- Add `starter-module-typescript`.
- Ensure starters do not use workspace dependencies.

### Phase 4: App Developer Loop

- Add reload action for folder-installed widgets.
- Improve install error UI.
- Improve surface loading error UI.
- Add log/debug affordances where practical.

### Phase 5: Skill

- Create `working-kit-widget-author` skill.
- Keep `SKILL.md` concise.
- Reference DevKit docs and CLI commands.
- Include only templates or scripts that are useful outside this repository.

## Acceptance Criteria

The DevKit is ready for external technical preview when:

- A developer can create a widget without touching the host app.
- A widget zip can be validated outside the app.
- A widget zip can be inspected outside the app.
- Starter templates work outside this repository.
- Docs do not assume pnpm or the Working Kit monorepo.
- The skill can create or modify a widget by following public docs and tools.

The DevKit is ready for broader external use when:

- `@working-kit/widget-sdk` or equivalent type support is publicly consumable.
- The CLI is published or otherwise easy to run.
- The app has a clear reload/debug loop for folder-installed widgets.
- Manifest/runtime v1 compatibility policy is documented.
