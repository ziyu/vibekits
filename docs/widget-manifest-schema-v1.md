# Widget Manifest Schema v1

This document is the human-readable schema reference for `manifest.json`.

## Required Fields

`id`

: Lowercase DNS-like identifier. Example: `com.example.my-widget`.

`name`

: Human-readable widget name.

`version`

: Semver-like widget version. Example: `1.0.0`.

`description`

: Short description shown in the widget manager.

`author`

: Package author or organization.

`entry`

: Relative path to the default entry file.

`icon`

: Icon identifier used by the host.

`permissions`

: Array of declared capabilities.

`defaultWindow`

: Default overlay or panel window settings.

`settingsSchema`

: Widget settings schema object. It can be empty.

## Optional Fields

`schemaVersion`

: Manifest schema version. Current value: `1`.

`surfaces`

: Map of named surfaces.

`contributions`

: Array of UI contribution descriptors.

## Permissions

Allowed values:

- `storage`
- `settings`
- `overlay`
- `window`
- `notification`
- `schedule`

`window` grants control over the current widget window only. It allows calls
such as close current window, start native drag, read current position, and
resize current window. It must not grant access to other widgets' windows or to
arbitrary host windows.

## Default Window

```json
{
  "kind": "overlay",
  "width": 360,
  "height": 180,
  "position": "bottom-right",
  "transparent": true,
  "clickThrough": false
}
```

`kind`

: `overlay`, `panel`, or `note`.

`width`

: Positive number.

`height`

: Positive number.

`position`

: `center-flyover`, `bottom-left`, `bottom-right`, `freeform`, or `hidden`.

`transparent`

: Boolean.

`clickThrough`

: Boolean.

## Surfaces

Surfaces define renderable UI entry points.

```json
{
  "main": {
    "entry": "dist/module.js",
    "renderer": "module"
  }
}
```

Surface ids must be lowercase text containing letters, numbers, dots, or
hyphens.

`entry`

: Relative path inside the package.

`renderer`

: `module` or `iframe`. Defaults to `iframe` when omitted.

`window`

: Optional window defaults for this surface.

## Contributions

Contributions declare where the host may render a surface.

```json
{
  "id": "dashboard",
  "slot": "dashboard.card",
  "label": "My Widget",
  "surface": "main",
  "icon": "sparkles"
}
```

`id`

: Unique id within the slot.

`slot`

: Host contribution slot.

`label`

: Human-readable label.

`surface`

: Surface id to render.

`icon`

: Optional icon identifier.

Allowed slots:

- `background`
- `dashboard.hero`
- `dashboard.card`
- `overlay.route`
- `settings.section`
- `nav.tab`
- `widget.action`

## Path Rules

Entry paths must:

- be relative
- stay inside the package
- not contain `..`
- point to files that exist when validating or packaging

## Compatibility

`schemaVersion: 1` is the current manifest contract. Future schema versions
should either remain backward compatible or require an explicit migration path.
