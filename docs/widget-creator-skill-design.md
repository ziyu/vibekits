# VibeKits Widget Creator Skill Design

This document designs a Codex skill for creating, modifying, validating, and
packaging VibeKits widget packages.

The skill's world is deliberately small:

```text
widget package in, .vibekits-widget.zip out
```

It should help an AI agent work inside any ordinary developer directory and
produce a valid widget package.

## Skill Name

Recommended folder name:

```text
vibekits-widget-creator
```

Recommended metadata:

```yaml
name: vibekits-widget-creator
description: Create, modify, validate, package, and debug VibeKits desktop widget packages. Use when authoring .vibekits-widget.zip packages, editing manifest.json, implementing module or iframe surfaces, adding dashboard/settings/tab/overlay/background/action contributions, or fixing widget package validation errors.
```

## Core Mental Model

The skill answers three questions.

### 1. Where Am I?

Classify the current working directory before editing:

- If it contains `manifest.json`, treat it as the widget package.
- If it contains one obvious child directory with `manifest.json`, use that child.
- If it contains multiple widget packages, pick the one named by the user or ask
  for the target directory.
- If no widget package exists and the user wants a new widget, create a new
  package directory.

Do not assume the directory is a JavaScript project. A minimal widget can be
plain HTML or plain JavaScript.

### 2. What Widget Am I Making?

Decide or infer:

- renderer: `module` or `iframe`
- surfaces: `main`, `settings`, `overlay`, `tab`, `background`, or custom names
- contributions: dashboard card, settings section, nav tab, overlay route,
  widget action, background
- permissions needed by runtime calls
- whether existing ids and storage keys must stay stable

### 3. How Do I Prove It Works?

Use the widget CLI as the source of truth:

```text
vibekits-widget validate . --json
vibekits-widget package . --out dist/widgets --json
vibekits-widget inspect <zip> --json
```

Fix validation errors and repeat until the package is valid.

## Package Manager Policy

Respect the package's existing tooling.

Infer package manager from lockfiles:

```text
package-lock.json    -> npm
pnpm-lock.yaml       -> pnpm
yarn.lock            -> yarn
bun.lock/bun.lockb   -> bun
```

If no package manager is clear, use neutral wording:

```text
<pm> install
<pm> run build
```

When the widget CLI is missing, add or suggest `@vibekits/widget-tools` using
the inferred package manager. Do not force one package manager.

Examples:

```text
npm exec --package @vibekits/widget-tools -- vibekits-widget validate . --json
pnpm dlx @vibekits/widget-tools validate . --json
yarn dlx @vibekits/widget-tools validate . --json
bunx @vibekits/widget-tools validate . --json
```

## Create Workflow

1. Determine the target directory.
2. Choose `module` or `iframe`.
3. Prefer `vibekits-widget init <dir> --renderer module|iframe` when the CLI
   is available.
4. Write or adjust `manifest.json`.
5. Implement entry files for declared surfaces.
6. Add package scripts only when useful for the local project.
7. Run build if the package has a build step.
8. Run validate, package, and inspect with `--json`.
9. Report the zip path plus declared surfaces, contributions, and permissions.

## Modify Workflow

1. Read `manifest.json`.
2. Inspect existing source files and package scripts.
3. Preserve stable identifiers unless the user explicitly asks:
   - widget `id`
   - surface ids
   - contribution ids
   - storage/settings keys
4. Make the requested source and manifest edits.
5. Run the package's build if needed.
6. Run validate, package, and inspect with `--json`.
7. Report behavior changes and any data migration risk.

## Manifest Contract

The skill should treat `manifest.json` as the package contract.

Required fields:

```json
{
  "schemaVersion": 1,
  "id": "com.example.my-widget",
  "name": "My Widget",
  "version": "1.0.0",
  "description": "Short widget description.",
  "author": "Author",
  "entry": "src/module.js",
  "icon": "sparkles",
  "permissions": ["storage", "settings", "overlay", "window"],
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
      "entry": "src/module.js",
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

Supported renderer modes:

```text
module
iframe
```

## Module Surface

For `renderer: "module"`, the entry should export `mount(context)` or a default
function.

```js
export function mount(context) {
  const { container, runtime, widget, surface, contribution, route } = context;
  container.textContent = widget.name;
  return () => container.replaceChildren();
}
```

Use module surfaces when the widget needs direct runtime access or lifecycle
cleanup.

Common runtime calls:

```js
runtime.storage.get("key", null);
runtime.settings.set("intervalMinutes", 30);
runtime.overlay.open("overlay");
runtime.notification.send({ title: "Break", body: "Stand up." });
runtime.window.closeCurrent();
runtime.window.startDrag();
```

Declare every capability used in `manifest.permissions`.
Window calls require `window`; overlay creation still requires `overlay`.

## Iframe Surface

For `renderer: "iframe"`, the entry is an HTML document. Prefer iframe when the
widget is simple, mostly static, or benefits from stronger browser isolation.

## Useful Guardrails

- Use `vibekits-widget`; do not hand-roll zip packaging.
- Do not skip `validate` and `inspect`.
- Do not declare permissions the widget does not use.
- Do not call runtime capabilities that are not declared.
- Do not change widget id, surface ids, contribution ids, or storage/settings
  keys unless the user explicitly accepts the compatibility impact.
- Do not overwrite existing files before identifying the target package.
- Do not put `node_modules` in the zip.
- Do not include unrelated source files unless the user asks for a source bundle.

## Validation Checklist

Required commands:

```text
vibekits-widget validate . --json
vibekits-widget package . --out dist/widgets --json
vibekits-widget inspect <zip> --json
```

Validation should confirm:

- manifest id is DNS-like lowercase text
- version is semver-like
- entry paths are safe relative paths
- every declared entry exists
- contribution surfaces exist
- permissions are supported
- contribution slots are supported
- renderer modes are supported
- zip does not contain `node_modules`

## Skill File Structure

Recommended implementation:

```text
vibekits-widget-creator/
  SKILL.md
  references/
    package-contract.md
    runtime-api.md
    validation.md
```

`SKILL.md` should stay short. References should contain detailed field lists,
runtime examples, and troubleshooting notes.

Do not bundle widget templates into the skill. Use `vibekits-widget init` for
starters so the skill and CLI do not drift.

## Expected Result

After the skill runs, the developer should have:

- a widget package directory
- a valid `manifest.json`
- implemented surface entry files
- a generated `.vibekits-widget.zip`
- a validation summary from `validate` and `inspect`
