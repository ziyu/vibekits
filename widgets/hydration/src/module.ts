import type { WidgetModuleMountContext, WidgetRuntime } from "@working-kit/widget-sdk";

const STATE_KEY = "reminder-state";

interface ReminderState {
  enabled: boolean;
  intervalMinutes: number;
  lastTriggeredAt?: string;
  tone: "gentle" | "direct";
}

const defaultState: ReminderState = {
  enabled: true,
  intervalMinutes: 50,
  lastTriggeredAt: new Date().toISOString(),
  tone: "gentle"
};

export function mount(context: WidgetModuleMountContext) {
  const { container, contribution, runtime, surface } = context;
  injectStyles();
  container.className = "wk-reminder-widget";

  if (contribution?.slot === "background" || surface.id === "background") {
    return mountBackground(runtime);
  }
  if (surface.id === "settings") {
    renderSettings(container, runtime);
  } else if (surface.id === "toast") {
    renderToast(container, runtime);
  } else {
    renderCard(container, runtime);
  }

  return () => container.replaceChildren();
}

function mountBackground(runtime: WidgetRuntime) {
  return runtime.schedule.setInterval("hydration-reminder", () => {
    if (runtime.host.globalSettings.quietMode === true) return;
    const state = getState(runtime);
    if (!shouldTriggerReminder(state)) return;

    void openToast(runtime);
    void runtime.notification.send({
      title: "Working Kit",
      body: "喝一口水，给脑子加点缓冲区。"
    });
    setState(runtime, { ...state, lastTriggeredAt: new Date().toISOString() });
  }, 30000);
}

function renderCard(container: HTMLElement, runtime: WidgetRuntime) {
  const state = getState(runtime);
  container.replaceChildren(
    el("section", { className: "wk-card accent-water" }, [
      el("div", { className: "wk-icon" }, ["💧"]),
      el("span", {}, ["喝水提醒"]),
      el("strong", {}, [nextReminderCopy(minutesUntilNextReminder(state))]),
      el("button", {
        className: "wk-button",
        onClick: () => {
          void openToast(runtime);
          setState(runtime, { ...getState(runtime), lastTriggeredAt: new Date().toISOString() });
          renderCard(container, runtime);
        }
      }, ["喝过了"])
    ])
  );
}

function renderSettings(container: HTMLElement, runtime: WidgetRuntime) {
  const state = getState(runtime);
  const range = el("input", { max: "120", min: "20", type: "range", value: String(state.intervalMinutes) });
  const value = el("strong", {}, [`${state.intervalMinutes} 分钟`]);
  const toggle = el("button", { className: state.enabled ? "toggle-on" : "toggle-off" }, [state.enabled ? "开启" : "关闭"]);

  range.addEventListener("input", () => {
    const next = { ...getState(runtime), intervalMinutes: Number(range.value) };
    setState(runtime, next);
    value.textContent = `${next.intervalMinutes} 分钟`;
  });
  toggle.addEventListener("click", () => {
    const next = { ...getState(runtime), enabled: !getState(runtime).enabled };
    setState(runtime, next);
    toggle.className = next.enabled ? "toggle-on" : "toggle-off";
    toggle.textContent = next.enabled ? "开启" : "关闭";
  });

  container.replaceChildren(
    el("section", { className: "wk-settings" }, [
      el("h2", {}, ["💧 喝水提醒"]),
      el("label", { className: "field-row" }, [el("span", {}, ["喝水间隔"]), range, value]),
      el("label", { className: "toggle-row" }, [el("span", {}, ["💧"]), el("strong", {}, ["启用喝水提醒"]), toggle])
    ])
  );
}

function renderToast(container: HTMLElement, runtime: WidgetRuntime) {
  container.replaceChildren(
    el("main", { className: "desktop-reminder-overlay" }, [
      el("aside", { className: "reminder-toast hydration-toast" }, [
        el("div", { className: "reminder-icon" }, ["💧"]),
        el("div", {}, [el("strong", {}, ["喝一口水"]), el("span", {}, ["给脑子和杯子都续一下。"])]),
        el("button", { className: "icon-button", onClick: () => runtime.window.closeCurrent(), title: "关闭" }, ["×"])
      ])
    ])
  );
}

function openToast(runtime: WidgetRuntime) {
  const bounds = getScreenBounds();
  const width = 380;
  const height = 124;
  const margin = 24;
  return runtime.overlay.open("toast", {
    label: "hydration-toast",
    window: {
      width,
      height,
      x: bounds.left + margin,
      y: bounds.top + bounds.height - height - margin,
      clickThrough: false,
      transparent: true,
      focused: false,
      decorations: false,
      resizable: false
    }
  });
}

function getState(runtime: WidgetRuntime) {
  return runtime.storage.get<ReminderState>(STATE_KEY, defaultState);
}

function setState(runtime: WidgetRuntime, state: ReminderState) {
  runtime.storage.set(STATE_KEY, state);
}

function minutesUntilNextReminder(config: ReminderState, now = new Date()): number {
  if (!config.enabled) return Number.POSITIVE_INFINITY;
  if (!config.lastTriggeredAt) return 0;
  const last = new Date(config.lastTriggeredAt).getTime();
  if (Number.isNaN(last)) return 0;
  return Math.max(0, Math.ceil(config.intervalMinutes - (now.getTime() - last) / 60000));
}

function shouldTriggerReminder(config: ReminderState, now = new Date()) {
  return minutesUntilNextReminder(config, now) === 0;
}

function nextReminderCopy(minutes: number) {
  if (minutes === Number.POSITIVE_INFINITY) return "已暂停";
  if (minutes <= 0) return "现在就喝一口";
  return `${minutes} 分钟后`;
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, children: Array<Node | string> = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    else if (key in node) (node as unknown as Record<string, unknown>)[key] = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children) node.append(child instanceof Node ? child : document.createTextNode(child));
  return node;
}

function injectStyles() {
  if (document.getElementById("wk-reminder-widget-style")) return;
  const style = document.createElement("style");
  style.id = "wk-reminder-widget-style";
  style.textContent = `
    .wk-reminder-widget { color: #20242b; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; height: 100%; width: 100%; }
    .wk-card { background: #dff8ef; border: 2px solid #20242b; border-radius: 8px; box-shadow: 6px 6px 0 #20242b; box-sizing: border-box; display: grid; gap: 10px; height: 100%; padding: 18px; }
    .wk-icon { align-items: center; background: #9bdcca; border: 2px solid #20242b; border-radius: 8px; display: flex; font-size: 22px; height: 44px; justify-content: center; width: 44px; }
    .wk-card span { color: #5c6270; font-size: 13px; font-weight: 900; }
    .wk-card strong { font-size: 26px; line-height: 1.05; }
    .wk-button, .toggle-on, .toggle-off { border: 2px solid #20242b; border-radius: 8px; cursor: pointer; font: inherit; font-weight: 900; padding: 8px 12px; }
    .wk-button, .toggle-on { background: #20242b; color: #fff; }
    .toggle-off { background: #fff; color: #20242b; }
    .wk-settings { display: grid; gap: 14px; }
    .wk-settings h2 { align-items: center; display: flex; font-size: 20px; gap: 8px; margin: 0; }
    .field-row, .toggle-row { align-items: center; background: #fff; border: 2px solid #20242b; border-radius: 8px; display: grid; gap: 10px; grid-template-columns: 110px 1fr auto; padding: 12px; }
    .desktop-reminder-overlay { align-items: end; background: transparent; display: flex; height: 100%; padding: 8px; width: 100%; }
    .reminder-toast { align-items: center; background: rgba(223,248,239,.96); border: 2px solid #20242b; border-radius: 8px; box-shadow: 6px 6px 0 rgba(32,36,43,.24); box-sizing: border-box; display: grid; gap: 12px; grid-template-columns: auto 1fr auto; min-height: 92px; padding: 14px; width: 100%; }
    .reminder-icon { font-size: 24px; }
    .reminder-toast strong, .reminder-toast span { display: block; }
    .reminder-toast span { color: #5c6270; font-size: 13px; margin-top: 3px; }
    .icon-button { align-items: center; background: #fff; border: 2px solid #20242b; border-radius: 8px; cursor: pointer; display: flex; font: inherit; font-size: 20px; font-weight: 900; height: 34px; justify-content: center; width: 34px; }
  `;
  document.head.append(style);
}
