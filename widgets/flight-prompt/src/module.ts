import type { WidgetModuleMountContext, WidgetRuntime } from "@working-kit/widget-sdk";

const DEFAULT_MESSAGE = "先别急，保存一下手头工作";

export function mount(context: WidgetModuleMountContext) {
  const { container, runtime, surface } = context;
  injectStyles();
  container.className = "wk-flight-widget";

  let cleanup = () => {};
  if (surface.id === "flyover") {
    cleanup = renderFlyover(container, runtime, context.route?.params.get("message") ?? DEFAULT_MESSAGE);
  } else {
    renderHero(container, runtime);
  }

  return () => {
    cleanup();
    container.replaceChildren();
  };
}

function renderHero(container: HTMLElement, runtime: WidgetRuntime) {
  container.replaceChildren(
    el("div", { className: "flight-hero" }, [
      el("button", { className: "flight-primary", onClick: () => openFlyover(runtime) }, ["✈ 飞一次"]),
      el("div", { className: "flight-strip" }, [
        el("div", { className: "flight-track" }, [
          el("div", { className: "mini-plane" }, ["✈"]),
          el("div", { className: "message-ribbon" }, [DEFAULT_MESSAGE])
        ])
      ])
    ])
  );
}

function renderFlyover(container: HTMLElement, runtime: WidgetRuntime, message: string) {
  const close = () => runtime.window.closeCurrent();
  const timer = window.setTimeout(close, 8400);
  const flight = el("div", { className: "desktop-flight", onAnimationEnd: close }, [
    el("div", { className: "desktop-flight-plane" }, ["✈"]),
    el("div", { className: "desktop-flight-banner" }, [message])
  ]);
  container.replaceChildren(el("main", { className: "desktop-flight-overlay" }, [flight]));
  return () => window.clearTimeout(timer);
}

function openFlyover(runtime: WidgetRuntime) {
  const bounds = getScreenBounds();
  const width = Math.max(bounds.width, 900);
  const height = 180;

  return runtime.overlay.open("flyover", {
    label: `flight-${Date.now()}`,
    params: { message: DEFAULT_MESSAGE },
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
  if (document.getElementById("wk-flight-widget-style")) return;
  const style = document.createElement("style");
  style.id = "wk-flight-widget-style";
  style.textContent = `
    .wk-flight-widget { height: 100%; width: 100%; }
    .flight-hero { align-items: center; display: grid; gap: 14px; grid-template-columns: auto 1fr; height: 100%; }
    .flight-primary { align-items: center; background: #20242b; border: 2px solid #20242b; border-radius: 8px; box-shadow: 4px 4px 0 rgba(32,36,43,.24); color: #fff; cursor: pointer; display: inline-flex; font: inherit; font-weight: 900; gap: 8px; padding: 11px 15px; white-space: nowrap; }
    .flight-strip { background: #d9edff; border: 2px solid #20242b; border-radius: 8px; height: 74px; overflow: hidden; position: relative; }
    .flight-track { align-items: center; animation: wk-flight-preview 6s linear infinite; display: flex; gap: 12px; left: -180px; position: absolute; top: 13px; }
    .mini-plane { font-size: 32px; line-height: 1; transform: rotate(12deg); }
    .message-ribbon { background: #fff7ca; border: 2px solid #20242b; border-radius: 999px; box-shadow: 4px 4px 0 rgba(32,36,43,.22); font-weight: 900; padding: 9px 14px; white-space: nowrap; }
    .desktop-flight-overlay { background: transparent; height: 100%; overflow: hidden; pointer-events: none; width: 100%; }
    .desktop-flight { align-items: center; animation: wk-flight-flyover 8.2s linear forwards; display: flex; gap: 14px; left: -560px; position: absolute; top: 48px; }
    .desktop-flight-plane { color: #20242b; font-size: 52px; line-height: 1; text-shadow: 3px 3px 0 rgba(255,255,255,.84); transform: rotate(12deg); }
    .desktop-flight-banner { background: rgba(255,247,202,.96); border: 2px solid #20242b; border-radius: 999px; box-shadow: 6px 6px 0 rgba(32,36,43,.28); color: #20242b; font-size: 24px; font-weight: 950; padding: 13px 22px; white-space: nowrap; }
    @keyframes wk-flight-preview { from { transform: translateX(0); } to { transform: translateX(820px); } }
    @keyframes wk-flight-flyover { from { transform: translateX(0); } to { transform: translateX(calc(100vw + 920px)); } }
  `;
  document.head.append(style);
}
