import type { WidgetModuleMountContext, WidgetRuntime } from "@working-kit/widget-sdk";

const DEFAULT_TARGET_MINUTES = 25;

type Child = Node | string | number;
type ElementProps = Record<string, unknown> & {
  className?: string;
  onClick?: EventListener;
  onInput?: EventListener;
  onPointerDown?: EventListener;
};

export function mount(context: WidgetModuleMountContext) {
  const { container, contribution, runtime, surface, widget } = context;
  const targetMinutes = runtime.settings.get("targetMinutes", DEFAULT_TARGET_MINUTES);
  const pulses = runtime.storage.get("pulses", 0);
  const lastPulse = runtime.storage.get("lastPulse", "Never");
  const isSettings = contribution?.slot === "settings.section" || surface.id === "settings";
  const isOverlay = surface.id === "pulse";

  container.className = "mk-module-focus-pulse";
  injectStyles();

  if (isSettings) {
    renderSettings(container, runtime, targetMinutes);
  } else if (isOverlay) {
    renderOverlay(container, runtime, targetMinutes, pulses, lastPulse);
  } else {
    renderMain(container, runtime, widget.name, targetMinutes, pulses, lastPulse);
  }

  return () => {
    container.replaceChildren();
  };
}

function renderMain(
  container: HTMLElement,
  runtime: WidgetRuntime,
  widgetName: string,
  targetMinutes: number,
  pulses: number,
  lastPulse: string
) {
  container.replaceChildren(
    el("section", { className: "module-card" }, [
      el("div", { className: "module-kicker" }, ["ES module surface"]),
      el("div", { className: "module-title-row" }, [
        el("h2", {}, [widgetName]),
        el("span", { className: "module-pill" }, [`${targetMinutes} min`])
      ]),
      el("p", { className: "module-copy" }, [
        "This UI is built from TypeScript, packaged with pnpm, and installed as a widget zip."
      ]),
      el("div", { className: "module-stats" }, [
        metric("Pulses", String(pulses)),
        metric("Last", lastPulse)
      ]),
      el("div", { className: "module-actions" }, [
        button("Record pulse", () => recordPulse(runtime, container, widgetName, targetMinutes)),
        button("Open overlay", () => openPulse(runtime)),
        button("Notify", () =>
          runtime.notification.send({
            title: "Module Focus Pulse",
            body: "The external module can call the shared notification capability."
          })
        )
      ])
    ])
  );
}

function renderSettings(container: HTMLElement, runtime: WidgetRuntime, targetMinutes: number) {
  const input = el("input", {
    className: "module-input",
    max: "120",
    min: "5",
    type: "number",
    value: String(targetMinutes)
  });
  const status = el("span", { className: "module-status" }, ["Saved locally"]);

  input.addEventListener("input", () => {
    const nextValue = Math.max(5, Math.min(120, Number(input.value || DEFAULT_TARGET_MINUTES)));
    runtime.settings.set("targetMinutes", nextValue);
    status.textContent = `Target saved: ${nextValue} min`;
  });

  container.replaceChildren(
    el("section", { className: "module-card module-settings" }, [
      el("div", { className: "module-kicker" }, ["settings.section contribution"]),
      el("h2", {}, ["Focus target"]),
      el("label", { className: "module-field" }, [
        el("span", {}, ["Target minutes"]),
        input
      ]),
      status,
      el("p", { className: "module-copy" }, [
        "This value uses the same runtime.settings API that built-in widgets receive."
      ])
    ])
  );
}

function renderOverlay(
  container: HTMLElement,
  runtime: WidgetRuntime,
  targetMinutes: number,
  pulses: number,
  lastPulse: string
) {
  container.replaceChildren(
    el("section", { className: "module-card module-overlay" }, [
      el("div", { className: "module-drag", onPointerDown: () => runtime.window.startDrag() }, [
        el("span", {}, ["Focus Pulse"])
      ]),
      el("h2", {}, ["Tiny reset"]),
      el("p", { className: "module-copy" }, [
        `Breathe for 20 seconds, then return to your ${targetMinutes}-minute focus loop.`
      ]),
      el("div", { className: "module-stats" }, [
        metric("Pulses", String(pulses)),
        metric("Last", lastPulse)
      ]),
      el("div", { className: "module-actions" }, [
        button("Done", () => {
          savePulse(runtime);
          runtime.window.closeCurrent();
        }),
        button("Close", () => runtime.window.closeCurrent())
      ])
    ])
  );
}

function recordPulse(runtime: WidgetRuntime, container: HTMLElement, widgetName: string, targetMinutes: number) {
  const { nextCount, now } = savePulse(runtime);
  renderMain(container, runtime, widgetName, targetMinutes, nextCount, now);
}

function savePulse(runtime: WidgetRuntime) {
  const nextCount = runtime.storage.get("pulses", 0) + 1;
  const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  runtime.storage.set("pulses", nextCount);
  runtime.storage.set("lastPulse", now);
  return { nextCount, now };
}

function openPulse(runtime: WidgetRuntime) {
  return runtime.overlay.open("pulse", {
    label: "module-focus-pulse",
    window: {
      width: 420,
      height: 240,
      clickThrough: false,
      decorations: false,
      focused: true,
      resizable: false,
      transparent: true
    }
  });
}

function metric(label: string, value: string) {
  return el("div", { className: "module-metric" }, [
    el("span", {}, [label]),
    el("strong", {}, [value])
  ]);
}

function button(label: string, onClick: EventListener) {
  return el("button", { className: "module-button", onClick }, [label]);
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: ElementProps = {},
  children: Child[] = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (key in node) {
      (node as unknown as Record<string, unknown>)[key] = value;
    } else {
      node.setAttribute(key, String(value));
    }
  }
  for (const child of children) {
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function injectStyles() {
  if (document.getElementById("module-focus-pulse-style")) return;

  const style = document.createElement("style");
  style.id = "module-focus-pulse-style";
  style.textContent = `
    .mk-module-focus-pulse {
      color: #20242b;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      height: 100%;
      width: 100%;
    }
    .module-card {
      background: linear-gradient(135deg, #dff8ef 0%, #fff7ca 58%, #f6d9ec 100%);
      border: 2px solid #20242b;
      border-radius: 8px;
      box-shadow: 6px 6px 0 #20242b;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 12px;
      height: 100%;
      min-height: 0;
      overflow: hidden;
      padding: 18px;
    }
    .module-overlay {
      background: linear-gradient(135deg, rgba(223, 248, 239, 0.95), rgba(255, 247, 202, 0.95));
    }
    .module-kicker,
    .module-status {
      color: #5c6270;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0;
      text-transform: uppercase;
    }
    .module-title-row,
    .module-actions,
    .module-stats,
    .module-drag {
      align-items: center;
      display: flex;
      gap: 10px;
    }
    .module-title-row,
    .module-drag {
      justify-content: space-between;
    }
    .module-drag {
      cursor: move;
      margin: -8px -8px 0;
      padding: 4px 8px;
    }
    .module-card h2 {
      font-size: 28px;
      line-height: 1;
      margin: 0;
    }
    .module-copy {
      color: #4b515c;
      font-size: 14px;
      line-height: 1.35;
      margin: 0;
    }
    .module-pill,
    .module-metric,
    .module-input {
      background: rgba(255, 255, 255, 0.72);
      border: 2px solid #20242b;
      border-radius: 8px;
    }
    .module-pill {
      font-size: 12px;
      font-weight: 900;
      padding: 6px 8px;
    }
    .module-stats {
      flex-wrap: wrap;
    }
    .module-metric {
      display: grid;
      gap: 2px;
      min-width: 84px;
      padding: 8px 10px;
    }
    .module-metric span,
    .module-field span {
      color: #5c6270;
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
    }
    .module-metric strong {
      font-size: 18px;
      line-height: 1;
    }
    .module-actions {
      flex-wrap: wrap;
      margin-top: auto;
    }
    .module-button {
      background: #20242b;
      border: 2px solid #20242b;
      border-radius: 8px;
      box-shadow: 3px 3px 0 rgba(32, 36, 43, 0.28);
      color: #ffffff;
      cursor: pointer;
      font: inherit;
      font-size: 13px;
      font-weight: 900;
      padding: 8px 10px;
    }
    .module-button:hover {
      transform: translateY(-1px);
    }
    .module-settings {
      background: linear-gradient(135deg, #f4f1e8 0%, #dff8ef 100%);
    }
    .module-field {
      display: grid;
      gap: 6px;
      max-width: 220px;
    }
    .module-input {
      box-sizing: border-box;
      color: #20242b;
      font: inherit;
      font-size: 20px;
      font-weight: 900;
      padding: 8px 10px;
      width: 100%;
    }
  `;
  document.head.append(style);
}
