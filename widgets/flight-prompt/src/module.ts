import type { WidgetModuleMountContext, WidgetRuntime } from "@vibekits/widget-sdk";

const SETTINGS_KEY = "prompt-settings";

interface PromptSettings {
  enabled: boolean;
  icon: string;
  message: string;
  durationMs: number;
}

const defaultSettings: PromptSettings = {
  enabled: true,
  icon: "plane",
  message: "先别急，保存一下手头工作",
  durationMs: 8200
};

export function mount(context: WidgetModuleMountContext) {
  const { container, runtime, surface } = context;
  injectStyles();
  container.className = "vk-flight-widget";

  let cleanup = () => {};
  if (surface.id === "flyover") {
    const settings = getSettings(runtime);
    cleanup = renderFlyover(container, runtime, {
      durationMs: settings.durationMs,
      icon: context.route?.params.get("icon") ?? settings.icon,
      message: context.route?.params.get("message") ?? settings.message
    });
  } else if (surface.id === "settings") {
    renderSettings(container, runtime);
  } else {
    renderHero(container, runtime);
  }

  return () => {
    cleanup();
    container.replaceChildren();
  };
}

function renderHero(container: HTMLElement, runtime: WidgetRuntime) {
  const settings = getSettings(runtime);
  const input = el("input", {
    className: "flight-input",
    maxLength: 42,
    placeholder: "写一句要飞过屏幕的提示",
    value: settings.message
  });
  const trigger = el("button", {
    className: "flight-primary",
    disabled: !settings.enabled,
    onClick: () => {
      const next = { ...getSettings(runtime), message: input.value.trim() || defaultSettings.message };
      setSettings(runtime, next);
      void openFlyover(runtime, next);
      renderHero(container, runtime);
    }
  }, ["飞一次"]);

  input.addEventListener("change", () => {
    setSettings(runtime, { ...getSettings(runtime), message: input.value.trim() || defaultSettings.message });
    renderHero(container, runtime);
  });

  container.replaceChildren(
    el("div", { className: "flight-hero" }, [
      el("div", { className: "flight-controls" }, [
        input,
        trigger
      ]),
      el("div", { className: "flight-strip" }, [
        el("div", { className: "flight-track" }, [
          el("div", { className: "mini-plane" }, [iconGlyph(settings.icon)]),
          el("div", { className: "message-ribbon" }, [settings.message])
        ])
      ])
    ])
  );
}

function renderSettings(container: HTMLElement, runtime: WidgetRuntime) {
  const settings = getSettings(runtime);
  const message = el("input", {
    className: "settings-input",
    maxLength: 42,
    value: settings.message
  });
  const duration = el("input", {
    max: "14000",
    min: "4200",
    step: "200",
    type: "range",
    value: String(settings.durationMs)
  });
  const durationValue = el("strong", {}, [`${(settings.durationMs / 1000).toFixed(1)} 秒`]);
  const icon = el("select", { value: settings.icon }, [
    option("plane", "飞机"),
    option("spark", "闪光"),
    option("bell", "提醒"),
    option("note", "便签")
  ]);
  const toggle = el("button", { className: settings.enabled ? "toggle-on" : "toggle-off" }, [settings.enabled ? "开启" : "暂停"]);

  message.addEventListener("change", () => {
    setSettings(runtime, { ...getSettings(runtime), message: message.value.trim() || defaultSettings.message });
  });
  duration.addEventListener("input", () => {
    const next = { ...getSettings(runtime), durationMs: Number(duration.value) };
    setSettings(runtime, next);
    durationValue.textContent = `${(next.durationMs / 1000).toFixed(1)} 秒`;
  });
  icon.addEventListener("change", () => {
    setSettings(runtime, { ...getSettings(runtime), icon: icon.value });
  });
  toggle.addEventListener("click", () => {
    const next = { ...getSettings(runtime), enabled: !getSettings(runtime).enabled };
    setSettings(runtime, next);
    toggle.className = next.enabled ? "toggle-on" : "toggle-off";
    toggle.textContent = next.enabled ? "开启" : "暂停";
  });

  container.replaceChildren(
    el("section", { className: "flight-settings" }, [
      el("h2", {}, ["飞过提示"]),
      el("label", { className: "field-row wide" }, [el("span", {}, ["提示文本"]), message]),
      el("label", { className: "field-row" }, [el("span", {}, ["图标"]), icon]),
      el("label", { className: "field-row" }, [el("span", {}, ["飞行时长"]), duration, durationValue]),
      el("label", { className: "toggle-row" }, [el("span", {}, ["启用"]), toggle])
    ])
  );
}

function renderFlyover(
  container: HTMLElement,
  runtime: WidgetRuntime,
  settings: Pick<PromptSettings, "durationMs" | "icon" | "message">
) {
  const close = () => runtime.window.closeCurrent();
  const timer = window.setTimeout(close, settings.durationMs + 200);
  const flight = el("div", { className: "desktop-flight", onAnimationEnd: close }, [
    el("div", { className: "desktop-flight-plane" }, [iconGlyph(settings.icon)]),
    el("div", { className: "desktop-flight-banner" }, [settings.message])
  ]);
  flight.style.setProperty("--flight-duration", `${settings.durationMs}ms`);
  container.replaceChildren(el("main", { className: "desktop-flight-overlay" }, [flight]));
  return () => window.clearTimeout(timer);
}

function openFlyover(runtime: WidgetRuntime, settings = getSettings(runtime)) {
  if (!settings.enabled) return Promise.resolve("");
  const bounds = getScreenBounds();
  const width = Math.max(bounds.width, 900);
  const height = 180;

  return runtime.overlay.open("flyover", {
    label: `flight-${Date.now()}`,
    params: { durationMs: settings.durationMs, icon: settings.icon, message: settings.message },
    window: {
      width,
      height,
      x: bounds.left,
      y: bounds.top + Math.max(80, Math.round((bounds.height - height) * 0.44)),
      clickThrough: true,
      transparent: true,
      focused: false,
      decorations: false,
      resizable: false
    }
  });
}

function getSettings(runtime: WidgetRuntime) {
  return normalizeSettings(runtime.settings.get<PromptSettings>(SETTINGS_KEY, defaultSettings));
}

function setSettings(runtime: WidgetRuntime, settings: PromptSettings) {
  runtime.settings.set(SETTINGS_KEY, normalizeSettings(settings));
}

function normalizeSettings(value: PromptSettings): PromptSettings {
  return {
    enabled: value.enabled !== false,
    icon: typeof value.icon === "string" && value.icon.trim() ? value.icon : defaultSettings.icon,
    message: typeof value.message === "string" && value.message.trim() ? value.message.trim() : defaultSettings.message,
    durationMs: clamp(Number(value.durationMs) || defaultSettings.durationMs, 4200, 14000)
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function iconGlyph(icon: string) {
  if (icon === "spark") return "✦";
  if (icon === "bell") return "!";
  if (icon === "note") return "[]";
  return "✈";
}

function option(value: string, label: string) {
  return el("option", { value }, [label]);
}

function getScreenBounds() {
  const screenWithOffsets = window.screen as Screen & { availLeft?: number; availTop?: number };
  return {
    left: screenWithOffsets.availLeft ?? 0,
    top: screenWithOffsets.availTop ?? 0,
    width: window.screen.availWidth || window.innerWidth,
    height: window.screen.availHeight || window.innerHeight
  };
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  children: Array<Node | string> = []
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
  for (const child of children) node.append(child instanceof Node ? child : document.createTextNode(child));
  return node;
}

function injectStyles() {
  if (document.getElementById("vk-flight-widget-style")) return;
  const style = document.createElement("style");
  style.id = "vk-flight-widget-style";
  style.textContent = `
    .vk-flight-widget { height: 100%; width: 100%; }
    .flight-hero { align-items: center; display: grid; gap: 14px; grid-template-columns: minmax(210px, .7fr) 1fr; height: 100%; }
    .flight-controls { display: grid; gap: 8px; }
    .flight-input, .settings-input, .field-row select { background: #fff; border: 2px solid #20242b; border-radius: 8px; box-sizing: border-box; color: #20242b; font: inherit; font-weight: 800; min-width: 0; padding: 10px 12px; width: 100%; }
    .flight-primary { align-items: center; background: #20242b; border: 2px solid #20242b; border-radius: 8px; box-shadow: 4px 4px 0 rgba(32,36,43,.24); color: #fff; cursor: pointer; display: inline-flex; font: inherit; font-weight: 900; gap: 8px; justify-content: center; padding: 10px 14px; white-space: nowrap; }
    .flight-primary:disabled { cursor: not-allowed; opacity: .48; }
    .flight-strip { background: #d9edff; border: 2px solid #20242b; border-radius: 8px; height: 74px; overflow: hidden; position: relative; }
    .flight-track { align-items: center; animation: vk-flight-preview 6s linear infinite; display: flex; gap: 12px; left: -180px; position: absolute; top: 13px; }
    .mini-plane { align-items: center; display: flex; font-size: 32px; height: 42px; justify-content: center; line-height: 1; min-width: 42px; transform: none; }
    .message-ribbon { background: #fff7ca; border: 2px solid #20242b; border-radius: 999px; box-shadow: 4px 4px 0 rgba(32,36,43,.22); font-weight: 900; padding: 9px 14px; white-space: nowrap; }
    .flight-settings { color: #20242b; display: grid; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; gap: 14px; }
    .flight-settings h2 { font-size: 20px; margin: 0; }
    .field-row, .toggle-row { align-items: center; background: #fff; border: 2px solid #20242b; border-radius: 8px; box-sizing: border-box; display: grid; gap: 10px; grid-template-columns: 92px 1fr auto; padding: 12px; }
    .field-row.wide { grid-template-columns: 92px 1fr; }
    .field-row span, .toggle-row span { color: #5c6270; font-size: 13px; font-weight: 900; }
    .toggle-row { grid-template-columns: 92px auto; justify-content: space-between; }
    .toggle-on, .toggle-off { border: 2px solid #20242b; border-radius: 8px; cursor: pointer; font: inherit; font-weight: 900; padding: 8px 12px; }
    .toggle-on { background: #20242b; color: #fff; }
    .toggle-off { background: #fff; color: #20242b; }
    .desktop-flight-overlay { background: transparent; height: 100%; overflow: hidden; pointer-events: none; width: 100%; }
    .desktop-flight { align-items: center; animation: vk-flight-flyover var(--flight-duration, 8200ms) linear forwards; display: flex; gap: 14px; left: -560px; position: absolute; top: 48px; }
    .desktop-flight-plane { align-items: center; color: #20242b; display: flex; font-size: 52px; height: 72px; justify-content: center; line-height: 1; min-width: 72px; text-shadow: 3px 3px 0 rgba(255,255,255,.84); transform: none; }
    .desktop-flight-banner { background: rgba(255,247,202,.96); border: 2px solid #20242b; border-radius: 999px; box-shadow: 6px 6px 0 rgba(32,36,43,.28); color: #20242b; font-size: 24px; font-weight: 950; padding: 13px 22px; white-space: nowrap; }
    @keyframes vk-flight-preview { from { transform: translateX(0); } to { transform: translateX(820px); } }
    @keyframes vk-flight-flyover { from { transform: translateX(0); } to { transform: translateX(calc(100vw + 920px)); } }
  `;
  document.head.append(style);
}
