# Package Contract

## Minimal Shape

```text
my-widget/
  manifest.json
  package.json
  src/
```

The package may be plain HTML/JS and does not need a build step.

## Manifest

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

## Permissions

Allowed:

```text
storage
schedule
overlay
notification
settings
```

Declare only capabilities the widget calls.

## Contribution Slots

Allowed:

```text
background
dashboard.hero
dashboard.card
overlay.route
settings.section
nav.tab
widget.action
```

Each contribution points to a surface id.

## Surfaces

Renderer values:

```text
module
iframe
```

Surface entry paths must be safe relative paths and must exist in the package.

Use stable ids. Changing widget id, surface ids, contribution ids, or
storage/settings keys can break existing user data or saved routes.
