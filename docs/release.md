# VibeKits Release Guide

This document describes the release shape for VibeKits and the minimum gates
that should pass before publishing a build. The current target is an alpha
desktop release plus developer tooling for local widget authors.

## Release Surfaces

VibeKits has three independently versioned release surfaces:

- Desktop app: the Tauri application in `apps/desktop`.
- Widget developer packages: `@vibekits/shared` and `@vibekits/widget-tools`.
- Official preinstalled widgets: zip packages built from `widgets/*` and
  bundled into the desktop app resources.

The desktop app is the primary product artifact. The npm packages support
external widget development and should only be promoted when their manifest and
packaging contracts are stable enough for authors to depend on.

## Release Channels

Use release channels to keep expectations clear:

- `alpha`: internal and early external testing. Breaking widget contract changes
  are allowed with release notes.
- `beta`: public testing. Manifest and runtime APIs should be migration-aware.
- `stable`: production releases. Breaking changes require a deprecation window.

The first public build should be `0.1.0-alpha.1` unless the product scope is
intentionally limited to private testing.

## Versioning

Keep these versions aligned for a desktop release:

- Root package version in `package.json`.
- Desktop package version in `apps/desktop/package.json`.
- Tauri bundle version in `apps/desktop/src-tauri/tauri.conf.json`.
- Rust crate version in `apps/desktop/src-tauri/Cargo.toml`.

Official widgets can use their own semver. If a preinstalled widget changes,
update its `manifest.json` version before regenerating the bundled widget
catalog. The app startup sync uses widget id, version, and package hash to
decide whether bundled package files should replace the installed copy.

When a preinstalled widget is removed from the bundled catalog, startup sync
removes its installed package files and registry entry. Widget data is preserved
under `widget-data/` so a replacement widget can migrate it.

## Preflight Gates

Run these checks before cutting a release:

```sh
pnpm release:check
```

`release:check` runs:

- `pnpm test`
- `pnpm build`
- `pnpm build:preinstalled`
- `node scripts/verify-release.mjs`
- `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`

`scripts/verify-release.mjs` reads the bundled widget catalog, verifies each
zip file exists, checks its sha256, and runs `vibekits-widget inspect` through
the built widget tools CLI. Each inspect result must report `Valid: yes`.

For a full desktop package check, run:

```sh
pnpm release:desktop
```

This runs `release:check` and then `pnpm tauri:build`.

## GitHub Actions

The repository has three release-related workflows:

- `.github/workflows/changeset-check.yml`: runs on pull requests and checks
  `pnpm changeset:status`. Pull requests that change published package
  contracts should include a changeset.
- `.github/workflows/ci.yml`: runs on pull requests and pushes to `main`, then
  executes `pnpm release:check`.
- `.github/workflows/release.yml`: runs on pushes to `main`, executes
  `pnpm release:check`, and then uses `changesets/action` to either open a
  Version PR or publish packages.

The release workflow behavior is:

1. If merged changes include pending `.changeset/*.md` files, the action opens
   or updates a Version PR titled `chore: version packages`.
2. The Version PR contains package version bumps, changelog updates, dependency
   range updates, and lockfile updates.
3. When the Version PR is merged into `main`, the release workflow runs again.
4. If there are no pending changesets and unpublished package versions exist,
   the workflow runs `pnpm release:publish`.

Publishing requires the repository secret `NPM_TOKEN`.

## Changesets

Use changesets for npm-published packages:

- `@vibekits/shared`
- `@vibekits/widget-tools`

Create a changeset for a user-visible change to either package:

```sh
pnpm changeset
```

The changeset config intentionally ignores the desktop app, private SDK/react
packages, and maintained widget packages. Those are versioned through desktop
release notes and app bundle artifacts for now.

## Desktop Release Flow

1. Create a release branch from `main`.
2. Update app versions and release notes.
3. Run the preflight gates.
4. Build the desktop bundle with `pnpm tauri:build`.
5. Smoke test a clean install.
6. Upload the platform artifacts to GitHub Releases.
7. Attach the bundled widget catalog and generated widget zip checksums to the
   release notes.

For macOS distribution outside the App Store, sign and notarize the app before
publishing. App Store distribution is not the first target because the desktop
host currently uses macOS private APIs for overlay behavior.

## npm Release Flow

The first npm candidates are:

- `@vibekits/shared`
- `@vibekits/widget-tools`

Before publishing:

```sh
pnpm release:check
pnpm --filter @vibekits/widget-tools pack --dry-run
```

Manual publishing should be rare. The preferred path is to merge a changeset
into `main`, let the release workflow create a Version PR, review that PR, and
merge it. The release workflow then publishes packages automatically.

If a manual publish is needed, use:

```sh
pnpm release:publish
```

Keep `@vibekits/widget-sdk` and `@vibekits/widget-react` private until the
runtime API is ready to support third-party module widgets as a public contract.

## Smoke Test Checklist

Test the desktop app from a clean app data directory:

- App launches and opens the control center.
- Preinstalled widgets sync into the installed widget registry.
- Widgets removed from the bundled catalog no longer appear after upgrade.
- Each bundled widget appears in its expected dashboard, tab, settings, or
  action slot.
- Overlay windows open and close correctly.
- Disabling a preinstalled widget hides its contributions.
- Re-launching the app preserves widget enabled state and widget data.
- A local folder widget installs, reloads, and renders.
- A `.vibekits-widget.zip` installs, reloads, and renders.

## Release Notes Template

Use this structure for release notes:

```md
## VibeKits <version>

Channel: alpha
Date: YYYY-MM-DD

### Desktop

- ...

### Widgets

- ...

### Widget Developer Tools

- ...

### Known Issues

- ...

### Checks

- pnpm test: passed
- pnpm build: passed
- cargo test: passed
- pnpm tauri:build: passed
```

## Current Release Risks

- `pnpm tauri:build` must pass in CI before any desktop artifact is published.
- Desktop and maintained widget packages currently rely heavily on
  `--passWithNoTests`; add smoke or integration coverage before beta.
- `csp` is currently disabled in the Tauri config. Keep this only for alpha
  builds and define a stricter policy before stable.
- Permission expansion for preinstalled widget upgrades needs an explicit user
  approval or migration policy.
