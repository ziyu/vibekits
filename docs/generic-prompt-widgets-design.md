# Generic Prompt Widgets Design

## Status

Draft design. This document describes how to make the current maintained prompt
widgets more general without changing the host runtime model.

## Background

The current preinstalled prompt widgets are too specific:

- `widgets/flight-prompt` is visually general, but its dashboard UI still uses a
  hard-coded default message when opening the flyover.
- `widgets/hydration` and `widgets/standup` duplicate almost the same schedule,
  card, settings, toast, and notification code. Their only meaningful
  differences are copy, icon, colors, default interval, and window position.
- The desktop host already has generic widget primitives: manifest
  contributions, module surfaces, scoped storage/settings, schedule callbacks,
  notifications, and overlay windows. The genericity problem is now inside the
  maintained widget packages, not in the host.

The next step should turn "drink water" and "stand up" into configurable reminder
content, while keeping all behavior behind normal widget surfaces.

## Goals

- Let the flyover prompt text be user-configurable.
- Replace the hydration and standup widgets with a generic configurable reminder
  widget.
- Keep the host unaware of reminder categories such as hydration, standup,
  posture, eye rest, or meeting prep.
- Preserve the existing widget package shape: `manifest.json`, `src/module.ts`,
  `dist/module.js`, and `.vibekits-widget.zip`.
- Preserve the existing runtime capabilities. No new SDK primitive is required
  for the first implementation.
- Support migration from existing hydration and standup state when possible.

## Non-Goals

- Build a host-rendered automatic form from `settingsSchema`.
- Add cloud sync or shared reminder templates.
- Add calendar, focus-session, or health-specific integrations.
- Create a new host-level reminder API.
- Keep hydration and standup as first-class concepts in the desktop app.

## Target Maintained Widgets

### Configurable Flyover Prompt

Package:

```text
widgets/flight-prompt
```

This can either keep the current widget id, `com.vibekits.flight-prompt`, or be
renamed in a later breaking migration. Keeping the id is the lower-risk first
step because existing preinstalled records can update in place.

Surfaces:

- `main`: dashboard hero with a text field, preview strip, and trigger button.
- `settings`: optional settings section for the same text and motion controls.
- `flyover`: click-through desktop overlay.

State:

```ts
interface FlyoverPromptSettings {
  message: string;
  icon: string;
  durationMs: number;
  enabled: boolean;
}
```

Default:

```ts
const defaultSettings: FlyoverPromptSettings = {
  message: "Remember to save your work",
  icon: "plane",
  durationMs: 8200,
  enabled: true
};
```

Behavior:

- `main` reads and writes `runtime.settings`.
- The "fly once" action opens `flyover` with the configured message.
- `flyover` still accepts `route.params.message` as an override.
- If no override is passed, `flyover` reads `runtime.settings.message`.
- `durationMs` controls both the CSS animation duration and the auto-close
  fallback timer.
- The overlay remains transparent, click-through, borderless, and auto-closing.

Manifest additions:

```json
{
  "settingsSchema": {
    "message": { "type": "string", "default": "Remember to save your work" },
    "icon": { "type": "string", "default": "plane" },
    "durationMs": { "type": "number", "default": 8200 },
    "enabled": { "type": "boolean", "default": true }
  },
  "contributions": [
    { "id": "hero", "slot": "dashboard.hero", "surface": "main" },
    { "id": "settings", "slot": "settings.section", "surface": "settings" },
    { "id": "flyover", "slot": "overlay.route", "surface": "flyover" },
    { "id": "open-flyover", "slot": "widget.action", "surface": "flyover" }
  ]
}
```

### Configurable Reminder Prompt

Package:

```text
widgets/reminders
```

Widget id:

```text
com.vibekits.reminders
```

This widget replaces `com.vibekits.hydration` and `com.vibekits.standup` as the
maintained general-purpose reminder widget.

Surfaces:

- `background`: scans configured reminders and opens reminder toasts.
- `main`: dashboard card showing the next reminder and a compact list summary.
- `settings`: reminder list editor.
- `toast`: desktop overlay for a single reminder.

State:

```ts
type ReminderPosition = "bottom-left" | "bottom-right";
type ReminderTheme = "mint" | "pink" | "yellow" | "blue" | "neutral";

interface ReminderItem {
  id: string;
  enabled: boolean;
  title: string;
  body: string;
  icon: string;
  actionLabel: string;
  intervalMinutes: number;
  position: ReminderPosition;
  theme: ReminderTheme;
  lastTriggeredAt?: string;
}

interface ReminderState {
  reminders: ReminderItem[];
  migratedFrom?: {
    hydration?: boolean;
    standup?: boolean;
  };
}
```

Storage:

```text
runtime.storage["reminder-state"]
```

Default state:

The clean default should be an empty reminder list plus a clear settings affordance
to create the first reminder. Product builds may optionally seed examples, but
examples should be ordinary editable `ReminderItem` objects, not hard-coded
special cases.

Example seed objects, if the product chooses to include them:

```ts
[
  {
    id: "water",
    enabled: true,
    title: "Drink water",
    body: "Take a small sip and reset for a moment.",
    icon: "droplets",
    actionLabel: "Done",
    intervalMinutes: 50,
    position: "bottom-left",
    theme: "mint"
  },
  {
    id: "stretch",
    enabled: true,
    title: "Move around",
    body: "Stand up for two minutes.",
    icon: "person-standing",
    actionLabel: "Done",
    intervalMinutes: 80,
    position: "bottom-right",
    theme: "pink"
  }
]
```

Background behavior:

- Runs a single interval, for example every 30 seconds.
- Returns early while `runtime.host.globalSettings.quietMode === true`.
- Reads all enabled reminders.
- Opens one toast for each due reminder, or only the earliest due reminder if
  duplicate windows feel too noisy.
- Updates `lastTriggeredAt` after opening the toast and sending the native
  notification.
- Opens the toast with `params.reminderId`.

Toast behavior:

- Reads `params.reminderId`.
- Looks up the corresponding `ReminderItem`.
- Falls back to the next due reminder if no id is supplied.
- Renders icon, title, body, and close button.
- Uses `actionLabel` for the acknowledgement button if the design includes one.
- Closes the current overlay through `runtime.window.closeCurrent()`, which
  requires the `window` permission.

Dashboard behavior:

- Shows the next enabled reminder.
- Shows `Paused` when there are no enabled reminders.
- Offers a compact "remind now" action for the next reminder.
- Avoids domain-specific labels such as "hydration" or "standup".

Settings behavior:

- Lists reminders with enable toggles.
- Supports create, edit, and delete.
- Exposes at minimum: title, body, icon, interval minutes, position, theme, and
  enabled.
- Keeps text editing in the widget surface for now. The host does not need an
  automatic settings renderer yet.

Manifest:

```json
{
  "schemaVersion": 1,
  "id": "com.vibekits.reminders",
  "name": "Reminders",
  "version": "1.0.0",
  "description": "Create configurable desktop reminder prompts.",
  "author": "VibeKits",
  "entry": "dist/module.js",
  "icon": "bell",
  "permissions": ["overlay", "window", "schedule", "storage", "notification", "settings"],
  "defaultWindow": {
    "kind": "overlay",
    "width": 380,
    "height": 124,
    "position": "bottom-right",
    "transparent": true,
    "clickThrough": false
  },
  "settingsSchema": {
    "reminders": { "type": "array", "default": [] }
  },
  "surfaces": {
    "main": { "entry": "dist/module.js", "renderer": "module" },
    "settings": { "entry": "dist/module.js", "renderer": "module" },
    "background": { "entry": "dist/module.js", "renderer": "module" },
    "toast": {
      "entry": "dist/module.js",
      "renderer": "module",
      "window": {
        "kind": "overlay",
        "width": 380,
        "height": 124,
        "position": "bottom-right",
        "transparent": true,
        "clickThrough": false
      }
    }
  },
  "contributions": [
    { "id": "background", "slot": "background", "label": "Reminder background", "surface": "background", "icon": "bell" },
    { "id": "dashboard", "slot": "dashboard.card", "label": "Reminders", "surface": "main", "icon": "bell" },
    { "id": "settings", "slot": "settings.section", "label": "Reminders", "surface": "settings", "icon": "bell" },
    { "id": "toast", "slot": "overlay.route", "label": "Reminder", "surface": "toast", "icon": "bell" },
    { "id": "remind-now", "slot": "widget.action", "label": "Remind now", "surface": "toast", "icon": "bell" }
  ]
}
```

## Migration Plan

### Existing Installed Widgets

The app currently ships:

- `com.vibekits.hydration`
- `com.vibekits.standup`
- `com.vibekits.flight-prompt`

The flyover widget can update in place.

The reminder migration has two viable paths:

1. Simple path: ship `com.vibekits.reminders` as a new preinstalled widget and
   stop listing hydration and standup in `preinstalled-widgets.json`. Existing
   user data for the old widgets remains on disk but is no longer surfaced.
2. Friendly path: on first mount, `com.vibekits.reminders` reads legacy
   localStorage keys for hydration and standup in browser mode, converts them
   into `ReminderItem` objects, and marks `migratedFrom`. Native storage
   migration can be added later if needed.

The recommended first implementation is the friendly path for browser/localStorage
state and no native migration. It is small, reversible, and does not add host
business logic.

### Catalog Updates

Update:

- `preinstalled-widgets.json`
- `apps/desktop/src-tauri/resources/widgets/widget-catalog.json`
- generated zip resources under `apps/desktop/src-tauri/resources/widgets/`

Remove from the preinstalled catalog:

- `widgets/hydration`
- `widgets/standup`

Add:

- `widgets/reminders`

Keep the old package directories until after the replacement has shipped and
manual QA is complete. Deleting them can be a separate cleanup.

## Implementation Phases

### Phase 1: Flyover Settings

- Add `settings` surface to `widgets/flight-prompt`.
- Store `message`, `icon`, `durationMs`, and `enabled` in `runtime.settings`.
- Replace `DEFAULT_MESSAGE` reads in dashboard-triggered flows with settings.
- Keep URL param override support.
- Package and verify the widget zip.

Acceptance:

- Editing the message changes the dashboard preview.
- Clicking "fly once" opens a flyover with the edited message.
- Opening `flyover?message=...` still overrides the saved message.
- The overlay remains click-through and auto-closes.

### Phase 2: Generic Reminders Widget

- Create `widgets/reminders`.
- Move shared reminder logic from hydration/standup into one module.
- Implement list-based state and next-reminder selection.
- Implement settings editor.
- Implement toast rendering from `ReminderItem`.
- Add browser/localStorage migration from hydration and standup if data exists.
- Add the new widget to the preinstalled build list.

Acceptance:

- A user can create a reminder with custom title/body/icon/interval/position.
- The dashboard card shows the next reminder.
- Background schedule opens the correct toast after the configured interval.
- Quiet mode suppresses reminder windows and native notifications.
- Multiple reminders do not require host code changes.

### Phase 3: Remove Product-Specific Preinstalls

- Remove hydration and standup from preinstalled widget catalogs.
- Rebuild preinstalled widget zips.
- Keep legacy package source for one release if useful for rollback.
- Update docs and examples to point to generic reminders.

Acceptance:

- Searching production host code and SDK code for hydration or standup returns no
  active product behavior.
- The desktop app still renders dashboard cards, settings sections, background
  schedules, widget actions, and overlays through the generic contribution path.

## Host Runtime Impact

No host runtime changes are required for the first implementation.

The existing capabilities are sufficient:

- `runtime.storage` for reminder list state.
- `runtime.settings` for flyover settings.
- `runtime.schedule.setInterval` for background reminders.
- `runtime.overlay.open` for toast and flyover windows.
- `runtime.notification.send` for native notifications.
- `runtime.window.closeCurrent` for toast close buttons. Widgets that call this
  must declare the `window` permission because current-window controls are gated
  separately from overlay creation.

Host changes should be limited to catalog/package updates unless a bug is found
in the generic contribution pipeline.

## Design Principles

- Domain words belong in editable defaults, not in host concepts.
- A reminder type is data, not a package.
- A maintained widget should look like an external widget that happens to ship
  with the app.
- The manifest describes surfaces and permissions; widget state describes user
  content.
- Migration should be best-effort and scoped to the replacement widget.

## Open Questions

- Should the default reminder list be empty, or should the app seed two editable
  examples for a friendlier first run?
- Should a due scan open all due reminders or only the earliest one?
- Should reminder positions be per-reminder in phase 2, or should they start as
  one widget-level setting?
- Should old hydration/standup packages be removed immediately after catalog
  replacement, or kept for one release as rollback source?
