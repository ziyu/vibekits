import type { WidgetModuleMountContext, WidgetRuntime } from "@vibekits/widget-sdk";

const STATE_KEY = "reminder-state";
const HYDRATION_LEGACY_KEY = "vibekits.widget.com.vibekits.hydration.storage.reminder-state";
const STANDUP_LEGACY_KEY = "vibekits.widget.com.vibekits.standup.storage.reminder-state";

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

const defaultState: ReminderState = {
  reminders: [
    {
      id: "default-break",
      enabled: true,
      title: "休息一下",
      body: "换个姿势，眨眨眼，再回来继续。",
      icon: "bell",
      actionLabel: "知道了",
      intervalMinutes: 45,
      position: "bottom-right",
      theme: "yellow",
      lastTriggeredAt: new Date().toISOString()
    }
  ]
};

export function mount(context: WidgetModuleMountContext) {
  const { container, contribution, runtime, surface } = context;
  injectStyles();
  container.className = "vk-reminders-widget";

  if (contribution?.slot === "background" || surface.id === "background") return mountBackground(runtime);
  if (surface.id === "settings") renderSettings(container, runtime);
  else if (surface.id === "toast") renderToast(container, runtime, context.route?.params.get("reminderId") ?? undefined);
  else renderCard(container, runtime);

  return () => container.replaceChildren();
}

function mountBackground(runtime: WidgetRuntime) {
  return runtime.schedule.setInterval("custom-reminders", () => {
    if (runtime.host.globalSettings.quietMode === true) return;
    const state = getState(runtime);
    const due = state.reminders.filter((reminder) => shouldTriggerReminder(reminder));
    const reminder = due[0];
    if (!reminder) return;

    void openToast(runtime, reminder.id);
    void runtime.notification.send({
      title: reminder.title,
      body: reminder.body
    });
    updateReminder(runtime, reminder.id, { lastTriggeredAt: new Date().toISOString() });
  }, 30000);
}

function renderCard(container: HTMLElement, runtime: WidgetRuntime) {
  const state = getState(runtime);
  const next = nextReminder(state.reminders);
  const theme = next?.theme ?? "neutral";
  const enabledCount = state.reminders.filter((reminder) => reminder.enabled).length;

  container.replaceChildren(
    el("section", { className: `vk-card theme-${theme}` }, [
      el("div", { className: "vk-icon" }, [iconGlyph(next?.icon ?? "bell")]),
      el("span", {}, [`定时提示 · ${enabledCount}/${state.reminders.length} 开启`]),
      el("strong", {}, [next ? next.title : "暂无提醒"]),
      el("small", {}, [next ? nextReminderCopy(minutesUntilNextReminder(next)) : "到设置里添加一个提醒"]),
      el("button", {
        className: "vk-button",
        disabled: !next,
        onClick: () => {
          if (!next) return;
          void openToast(runtime, next.id);
          updateReminder(runtime, next.id, { lastTriggeredAt: new Date().toISOString() });
          renderCard(container, runtime);
        }
      }, ["提醒一次"])
    ])
  );
}

function renderSettings(container: HTMLElement, runtime: WidgetRuntime) {
  const state = getState(runtime);
  const enabledCount = state.reminders.filter((reminder) => reminder.enabled).length;
  const list = el("div", { className: "reminder-list" }, state.reminders.map((reminder, index) => renderReminderEditor(container, runtime, reminder, index)));
  const addButton = el("button", {
    className: "add-button",
    onClick: () => {
      const nextReminderItem = createReminder();
      setState(runtime, { ...getState(runtime), reminders: [...getState(runtime).reminders, nextReminderItem] });
      renderSettings(container, runtime);
    }
  }, ["新增定时提示"]);

  container.replaceChildren(
    el("section", { className: "reminder-settings" }, [
      el("div", { className: "settings-head" }, [
        el("div", {}, [
          el("h2", {}, ["定时提示"]),
          el("p", { className: "settings-copy" }, [`管理 ${state.reminders.length} 个提示，${enabledCount} 个已开启。每个提示都可以设置自己的间隔时间。`])
        ]),
        addButton
      ]),
      state.reminders.length > 0 ? list : el("p", { className: "empty-copy" }, ["还没有定时提示。添加一个，就能让任何文本按间隔出现在桌面上。"])
    ])
  );
}

function renderReminderEditor(container: HTMLElement, runtime: WidgetRuntime, reminder: ReminderItem, index: number) {
  const title = el("input", { maxLength: 28, value: reminder.title });
  const body = el("input", { maxLength: 72, value: reminder.body });
  const interval = el("input", { max: "180", min: "5", step: "5", type: "range", value: String(reminder.intervalMinutes) });
  const intervalNumber = el("input", {
    className: "interval-number",
    max: "180",
    min: "5",
    step: "5",
    type: "number",
    value: String(reminder.intervalMinutes)
  });
  const icon = el("select", { value: reminder.icon }, [
    option("bell", "提醒"),
    option("spark", "闪光"),
    option("eye", "眼睛"),
    option("walk", "走动"),
    option("drop", "水滴")
  ]);
  const position = el("select", { value: reminder.position }, [
    option("bottom-right", "右下角"),
    option("bottom-left", "左下角")
  ]);
  const theme = el("select", { value: reminder.theme }, [
    option("yellow", "暖黄"),
    option("mint", "薄荷"),
    option("blue", "蓝色"),
    option("pink", "粉色"),
    option("neutral", "黑白")
  ]);
  const enabled = el("button", { className: reminder.enabled ? "toggle-on" : "toggle-off" }, [reminder.enabled ? "开启" : "暂停"]);
  const setIntervalMinutes = (value: number) => {
    const intervalMinutes = clamp(value, 5, 180);
    interval.value = String(intervalMinutes);
    intervalNumber.value = String(intervalMinutes);
    updateReminder(runtime, reminder.id, { intervalMinutes });
  };

  title.addEventListener("change", () => updateAndRender(container, runtime, reminder.id, { title: title.value.trim() || "未命名提醒" }));
  body.addEventListener("change", () => updateAndRender(container, runtime, reminder.id, { body: body.value.trim() || "该休息一下了。" }));
  icon.addEventListener("change", () => updateAndRender(container, runtime, reminder.id, { icon: icon.value }));
  position.addEventListener("change", () => updateAndRender(container, runtime, reminder.id, { position: position.value as ReminderPosition }));
  theme.addEventListener("change", () => updateAndRender(container, runtime, reminder.id, { theme: theme.value as ReminderTheme }));
  interval.addEventListener("input", () => {
    setIntervalMinutes(Number(interval.value));
  });
  intervalNumber.addEventListener("change", () => {
    setIntervalMinutes(Number(intervalNumber.value) || reminder.intervalMinutes);
  });
  enabled.addEventListener("click", () => updateAndRender(container, runtime, reminder.id, { enabled: !getReminder(runtime, reminder.id)?.enabled }));

  return el("article", { className: `reminder-editor theme-${reminder.theme}` }, [
    el("div", { className: "editor-top" }, [
      el("div", { className: "editor-title" }, [
        el("div", { className: "editor-icon" }, [iconGlyph(reminder.icon)]),
        el("strong", {}, [`提示 ${index + 1}`])
      ]),
      enabled
    ]),
    el("label", { className: "editor-field" }, [el("span", {}, ["标题"]), title]),
    el("label", { className: "editor-field" }, [el("span", {}, ["内容"]), body]),
    el("label", { className: "editor-field interval-field" }, [
      el("span", {}, ["间隔时间"]),
      el("div", { className: "interval-control" }, [
        interval,
        el("div", { className: "interval-input-wrap" }, [intervalNumber, el("em", {}, ["分钟"])])
      ])
    ]),
    el("div", { className: "editor-grid" }, [
      el("label", { className: "editor-field" }, [el("span", {}, ["图标"]), icon]),
      el("label", { className: "editor-field" }, [el("span", {}, ["位置"]), position]),
      el("label", { className: "editor-field" }, [el("span", {}, ["颜色"]), theme])
    ]),
    el("div", { className: "editor-actions" }, [
      el("button", {
        className: "ghost-button",
        onClick: () => {
          void openToast(runtime, reminder.id);
          updateReminder(runtime, reminder.id, { lastTriggeredAt: new Date().toISOString() });
        }
      }, ["预览"]),
      el("button", {
        className: "danger-button",
        onClick: () => {
          const state = getState(runtime);
          setState(runtime, { ...state, reminders: state.reminders.filter((item) => item.id !== reminder.id) });
          renderSettings(container, runtime);
        }
      }, ["删除"])
    ])
  ]);
}

function renderToast(container: HTMLElement, runtime: WidgetRuntime, reminderId?: string) {
  const state = getState(runtime);
  const reminder = state.reminders.find((item) => item.id === reminderId) ?? nextReminder(state.reminders) ?? state.reminders[0];

  if (!reminder) {
    container.replaceChildren(
      el("main", { className: "desktop-reminder-overlay" }, [
        el("aside", { className: "reminder-toast theme-neutral" }, [
          el("div", { className: "reminder-icon" }, ["!"]),
          el("div", {}, [el("strong", {}, ["暂无提醒"]), el("span", {}, ["先去设置里添加一个提醒。"])]),
          el("button", { className: "icon-button", onClick: () => runtime.window.closeCurrent(), title: "关闭" }, ["x"])
        ])
      ])
    );
    return;
  }

  container.replaceChildren(
    el("main", { className: "desktop-reminder-overlay" }, [
      el("aside", { className: `reminder-toast theme-${reminder.theme}` }, [
        el("div", { className: "reminder-icon" }, [iconGlyph(reminder.icon)]),
        el("div", {}, [el("strong", {}, [reminder.title]), el("span", {}, [reminder.body])]),
        el("button", {
          className: "ack-button",
          onClick: () => {
            updateReminder(runtime, reminder.id, { lastTriggeredAt: new Date().toISOString() });
            void runtime.window.closeCurrent();
          }
        }, [reminder.actionLabel || "完成"]),
        el("button", { className: "icon-button", onClick: () => runtime.window.closeCurrent(), title: "关闭" }, ["x"])
      ])
    ])
  );
}

function openToast(runtime: WidgetRuntime, reminderId: string) {
  const reminder = getReminder(runtime, reminderId);
  const bounds = getScreenBounds();
  const width = 420;
  const height = 168;
  const margin = 24;
  const x = reminder?.position === "bottom-left"
    ? bounds.left + margin
    : bounds.left + bounds.width - width - margin;

  return runtime.overlay.open("toast", {
    label: `reminder-${reminderId}-${Date.now()}`,
    params: { reminderId },
    window: {
      width,
      height,
      x,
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
  const stored = runtime.storage.get<ReminderState>(STATE_KEY, defaultState);
  const normalized = normalizeState(stored);
  const migrated = migrateLegacyState(normalized);
  if (JSON.stringify(migrated) !== JSON.stringify(stored)) runtime.storage.set(STATE_KEY, migrated);
  return migrated;
}

function setState(runtime: WidgetRuntime, state: ReminderState) {
  runtime.storage.set(STATE_KEY, normalizeState(state));
}

function normalizeState(state: ReminderState): ReminderState {
  const reminders = Array.isArray(state.reminders) ? state.reminders.map(normalizeReminder).filter(Boolean) as ReminderItem[] : [];
  return {
    reminders,
    migratedFrom: state.migratedFrom
  };
}

function normalizeReminder(reminder: ReminderItem): ReminderItem | null {
  if (!reminder || typeof reminder !== "object") return null;
  return {
    id: typeof reminder.id === "string" && reminder.id ? reminder.id : createId(),
    enabled: reminder.enabled !== false,
    title: textOr(reminder.title, "未命名提醒"),
    body: textOr(reminder.body, "该休息一下了。"),
    icon: textOr(reminder.icon, "bell"),
    actionLabel: textOr(reminder.actionLabel, "知道了"),
    intervalMinutes: clamp(Number(reminder.intervalMinutes) || 45, 5, 180),
    position: reminder.position === "bottom-left" ? "bottom-left" : "bottom-right",
    theme: normalizeTheme(reminder.theme),
    lastTriggeredAt: typeof reminder.lastTriggeredAt === "string" ? reminder.lastTriggeredAt : new Date().toISOString()
  };
}

function migrateLegacyState(state: ReminderState): ReminderState {
  const migratedFrom = state.migratedFrom ?? {};
  const additions: ReminderItem[] = [];

  if (!migratedFrom.hydration) {
    const hydration = readLegacy(HYDRATION_LEGACY_KEY);
    if (hydration) {
      additions.push({
        id: "legacy-hydration",
        enabled: hydration.enabled !== false,
        title: "喝水提醒",
        body: "喝一口水，给自己一点缓冲。",
        icon: "drop",
        actionLabel: "喝过了",
        intervalMinutes: clamp(Number(hydration.intervalMinutes) || 50, 5, 180),
        position: "bottom-left",
        theme: "mint",
        lastTriggeredAt: typeof hydration.lastTriggeredAt === "string" ? hydration.lastTriggeredAt : new Date().toISOString()
      });
      migratedFrom.hydration = true;
    }
  }

  if (!migratedFrom.standup) {
    const standup = readLegacy(STANDUP_LEGACY_KEY);
    if (standup) {
      additions.push({
        id: "legacy-standup",
        enabled: standup.enabled !== false,
        title: "活动一下",
        body: "站起来走两步，别让肩颈加班。",
        icon: "walk",
        actionLabel: "活动了",
        intervalMinutes: clamp(Number(standup.intervalMinutes) || 80, 5, 180),
        position: "bottom-right",
        theme: "pink",
        lastTriggeredAt: typeof standup.lastTriggeredAt === "string" ? standup.lastTriggeredAt : new Date().toISOString()
      });
      migratedFrom.standup = true;
    }
  }

  if (additions.length === 0 && migratedFrom === state.migratedFrom) return state;

  const existingIds = new Set(state.reminders.map((reminder) => reminder.id));
  const reminders = [...state.reminders, ...additions.filter((reminder) => !existingIds.has(reminder.id))];
  return { reminders, migratedFrom };
}

function readLegacy(key: string): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function getReminder(runtime: WidgetRuntime, id: string) {
  return getState(runtime).reminders.find((reminder) => reminder.id === id);
}

function updateReminder(runtime: WidgetRuntime, id: string, patch: Partial<ReminderItem>) {
  const state = getState(runtime);
  setState(runtime, {
    ...state,
    reminders: state.reminders.map((reminder) => reminder.id === id ? normalizeReminder({ ...reminder, ...patch } as ReminderItem) ?? reminder : reminder)
  });
}

function updateAndRender(container: HTMLElement, runtime: WidgetRuntime, id: string, patch: Partial<ReminderItem>) {
  updateReminder(runtime, id, patch);
  renderSettings(container, runtime);
}

function nextReminder(reminders: ReminderItem[]) {
  return reminders
    .filter((reminder) => reminder.enabled)
    .sort((left, right) => minutesUntilNextReminder(left) - minutesUntilNextReminder(right))[0];
}

function minutesUntilNextReminder(reminder: ReminderItem, now = new Date()) {
  if (!reminder.enabled) return Number.POSITIVE_INFINITY;
  if (!reminder.lastTriggeredAt) return 0;
  const last = new Date(reminder.lastTriggeredAt).getTime();
  if (Number.isNaN(last)) return 0;
  return Math.max(0, Math.ceil(reminder.intervalMinutes - (now.getTime() - last) / 60000));
}

function shouldTriggerReminder(reminder: ReminderItem) {
  return minutesUntilNextReminder(reminder) === 0;
}

function nextReminderCopy(minutes: number) {
  if (minutes === Number.POSITIVE_INFINITY) return "已暂停";
  if (minutes <= 0) return "现在就可以提醒";
  return `${minutes} 分钟后`;
}

function createReminder(): ReminderItem {
  return {
    id: createId(),
    enabled: true,
    title: "新的提醒",
    body: "写一句会出现在桌面上的提示。",
    icon: "bell",
    actionLabel: "知道了",
    intervalMinutes: 30,
    position: "bottom-right",
    theme: "blue",
    lastTriggeredAt: new Date().toISOString()
  };
}

function createId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `reminder-${Date.now()}`;
}

function textOr(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function normalizeTheme(theme: unknown): ReminderTheme {
  if (theme === "mint" || theme === "pink" || theme === "yellow" || theme === "blue" || theme === "neutral") return theme;
  return "yellow";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function iconGlyph(icon: string) {
  if (icon === "spark") return "✦";
  if (icon === "eye") return "◉";
  if (icon === "walk") return "↟";
  if (icon === "drop") return "◆";
  return "!";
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
  if (document.getElementById("vk-reminders-widget-style")) return;
  const style = document.createElement("style");
  style.id = "vk-reminders-widget-style";
  style.textContent = `
    .vk-reminders-widget { color: #20242b; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; height: 100%; width: 100%; }
    .vk-card { border: 2px solid #20242b; border-radius: 8px; box-shadow: 6px 6px 0 #20242b; box-sizing: border-box; display: grid; gap: 8px; height: 100%; padding: 18px; }
    .theme-yellow { background: #fff0a8; }
    .theme-mint { background: #dff8ef; }
    .theme-pink { background: #f6d9ec; }
    .theme-blue { background: #d9edff; }
    .theme-neutral { background: #f6f4ee; }
    .vk-icon, .editor-icon, .reminder-icon { align-items: center; background: rgba(255,255,255,.64); border: 2px solid #20242b; border-radius: 8px; display: flex; font-size: 22px; font-weight: 950; height: 44px; justify-content: center; width: 44px; }
    .vk-card span { color: #5c6270; font-size: 13px; font-weight: 900; }
    .vk-card strong { font-size: 24px; line-height: 1.05; }
    .vk-card small { color: #5c6270; font-size: 13px; font-weight: 800; }
    .vk-button, .add-button, .ghost-button, .danger-button, .toggle-on, .toggle-off, .ack-button { border: 2px solid #20242b; border-radius: 8px; cursor: pointer; font: inherit; font-weight: 900; padding: 8px 12px; }
    .vk-button, .add-button, .toggle-on, .ack-button { background: #20242b; color: #fff; }
    .vk-button:disabled { cursor: not-allowed; opacity: .45; }
    .toggle-off, .ghost-button { background: #fff; color: #20242b; }
    .danger-button { background: #fff; color: #9f2525; }
    .reminder-settings { display: grid; gap: 14px; }
    .settings-head, .editor-top, .editor-actions { align-items: center; display: flex; justify-content: space-between; gap: 10px; }
    .settings-head h2 { font-size: 20px; margin: 0; }
    .settings-copy { color: #5c6270; font-size: 13px; font-weight: 800; line-height: 1.35; margin: 4px 0 0; }
    .empty-copy { background: #fff; border: 2px solid #20242b; border-radius: 8px; color: #5c6270; font-weight: 800; margin: 0; padding: 14px; }
    .reminder-list { display: grid; gap: 12px; }
    .reminder-editor { border: 2px solid #20242b; border-radius: 8px; box-shadow: 4px 4px 0 rgba(32,36,43,.24); box-sizing: border-box; display: grid; gap: 10px; padding: 12px; }
    .editor-field { display: grid; gap: 6px; }
    .editor-field span { color: #5c6270; font-size: 12px; font-weight: 900; }
    .editor-title { align-items: center; display: flex; gap: 10px; }
    .editor-title strong { font-size: 15px; }
    .editor-field input, .editor-field select { background: #fff; border: 2px solid #20242b; border-radius: 8px; box-sizing: border-box; color: #20242b; font: inherit; font-weight: 800; min-width: 0; padding: 8px 10px; width: 100%; }
    .editor-grid { display: grid; gap: 10px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .interval-control { align-items: center; display: grid; gap: 10px; grid-template-columns: minmax(120px, 1fr) 112px; }
    .interval-input-wrap { align-items: center; display: grid; gap: 6px; grid-template-columns: 1fr auto; }
    .interval-input-wrap em { color: #5c6270; font-size: 12px; font-style: normal; font-weight: 900; }
    .desktop-reminder-overlay { align-items: center; background: transparent; box-sizing: border-box; display: flex; height: 100%; padding: 12px; width: 100%; }
    .reminder-toast { align-items: center; animation: vk-reminder-rise 180ms cubic-bezier(.2,.8,.2,1) both; border: 2px solid #20242b; border-radius: 8px; box-shadow: 6px 6px 0 rgba(32,36,43,.24); box-sizing: border-box; display: grid; gap: 10px; grid-template-columns: auto minmax(0, 1fr) auto auto; min-height: 112px; padding: 14px; width: 100%; }
    .reminder-toast strong, .reminder-toast span { display: block; }
    .reminder-toast strong { font-size: 17px; }
    .reminder-toast span { color: #5c6270; font-size: 13px; margin-top: 3px; }
    .icon-button { align-items: center; background: #fff; border: 2px solid #20242b; border-radius: 8px; cursor: pointer; display: flex; font: inherit; font-size: 16px; font-weight: 950; height: 34px; justify-content: center; width: 34px; }
    @keyframes vk-reminder-rise { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
  `;
  document.head.append(style);
}
