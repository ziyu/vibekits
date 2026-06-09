# Widget Runtime API v1

This document describes the runtime object passed to module widget surfaces.

```js
export function mount(context) {
  const { runtime } = context;
}
```

## Mount Context

`WidgetModuleMountContext` contains:

- `baseUrl`: base URL for the widget package
- `container`: DOM element owned by the host
- `contribution`: contribution descriptor when mounted through a slot
- `route`: overlay route data when mounted in an overlay
- `runtime`: widget runtime object
- `surface`: current surface descriptor
- `widget`: host-visible widget metadata

The mount function may return a cleanup function.

## Storage

Required permission: `storage`.

```js
await runtime.storage.set("draft", { text: "hello" });
const draft = runtime.storage.get("draft", null);
runtime.storage.delete("draft");
```

Storage is scoped by widget id. One widget cannot read another widget's keys.

## Settings

Required permission: `settings`.

```js
const interval = runtime.settings.get("intervalMinutes", 30);
runtime.settings.set("intervalMinutes", 45);
```

Settings are also scoped by widget id.

## Overlay

Required permission: `overlay`.

```js
await runtime.overlay.open("overlay", {
  label: "quick-overlay",
  window: {
    width: 360,
    height: 180,
    clickThrough: false,
    transparent: true
  }
});

runtime.overlay.close("quick-overlay");
```

Use overlay surfaces for flyovers, reminders, pinned notes, and other desktop UI.

## Schedule

Required permission: `schedule`.

```js
const stop = runtime.schedule.setInterval("hydrate", () => {
  runtime.overlay.open("main");
}, 30 * 60 * 1000);

stop();
```

The current API supports in-process intervals. Persistent schedule recovery is a
host concern and may evolve.

## Notification

Required permission: `notification`.

```js
await runtime.notification.send({
  title: "Break time",
  body: "Stand up for a minute."
});
```

Notification availability depends on desktop OS permission state.

## Events

No manifest permission required.

```js
runtime.events.emit("completed", { at: Date.now() });

const unsubscribe = runtime.events.subscribe("completed", (payload) => {
  runtime.logger.info("completed", payload);
});
```

Events are useful inside one widget package. Do not use them as a stable
cross-widget protocol.

## Logger

No manifest permission required.

```js
runtime.logger.info("mounted", { surface: "main" });
runtime.logger.error("failed to load data");
```

Logs are intended for development and diagnostics.

## Window

Required permission: `window`.

```js
runtime.window.startDrag();
const position = await runtime.window.positionCurrent();
await runtime.window.resizeCurrent({ width: 320, height: 240 });
runtime.window.closeCurrent();
```

Window calls are scoped to the current widget window. They cannot target another
widget or an arbitrary host window. `startDrag` is useful for draggable note-like
widgets, `positionCurrent` is useful for restoring freeform overlays,
`resizeCurrent` adjusts the current overlay size, and `closeCurrent` closes the
current overlay window when the host supports it.

## Common Errors

Missing permission

: Declare the capability in `manifest.permissions`.

Blank module surface

: Confirm the entry exports `mount(context)` or `default(context)`.

Missing overlay

: Confirm the target surface exists and is packaged.

Data not persisted

: Confirm the widget uses `runtime.storage` or `runtime.settings` and declares
  the matching permission.
