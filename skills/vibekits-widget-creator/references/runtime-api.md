# Runtime API

## Module Surface

For `renderer: "module"`, export `mount(context)` or a default function.

```js
export function mount(context) {
  const { container, runtime, widget, surface, contribution, route } = context;

  const root = document.createElement("section");
  root.textContent = widget.name;
  container.replaceChildren(root);

  return () => root.remove();
}
```

Use module surfaces when the widget needs runtime services, overlay control, or
cleanup.

## Iframe Surface

For `renderer: "iframe"`, the entry is an HTML document.

```html
<!doctype html>
<html>
  <body>
    <main>My widget</main>
  </body>
</html>
```

Use iframe surfaces for simple, mostly static, or strongly isolated UI.

## Runtime Calls

Storage, requires `storage`:

```js
const value = runtime.storage.get("key", null);
runtime.storage.set("key", value);
runtime.storage.delete("key");
```

Settings, requires `settings`:

```js
const minutes = runtime.settings.get("intervalMinutes", 30);
runtime.settings.set("intervalMinutes", minutes);
```

Overlay, requires `overlay`:

```js
runtime.overlay.open("overlay");
runtime.overlay.close();
runtime.window.closeCurrent();
runtime.window.startDrag();
```

Notification, requires `notification`:

```js
runtime.notification.send({
  title: "Break",
  body: "Stand up for a minute."
});
```

Schedule, requires `schedule`:

```js
const stop = runtime.schedule.setInterval("tick", () => {
  runtime.overlay.open("overlay");
}, 30 * 60 * 1000);
```

Logger and events do not require manifest permissions:

```js
runtime.logger.info("mounted", { surface: surface.id });
runtime.events.emit("done", { at: Date.now() });
```
