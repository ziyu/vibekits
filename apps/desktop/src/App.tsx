import { useEffect, useMemo, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Coffee,
  Droplets,
  GripHorizontal,
  PackagePlus,
  Pause,
  Pin,
  Plane,
  Play,
  Plus,
  Power,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Timer,
  Trash2,
  Upload,
  X
} from "lucide-react";
import { builtInWidgetRecords } from "@working-kit/builtin-widgets";
import type { WidgetInstallRecord } from "@working-kit/shared";
import { createDemoPluginRecord } from "./lib/demoPlugin";
import {
  getNativeAutostart,
  installNativePluginFromPath,
  isTauriRuntime,
  listNativePlugins,
  notify,
  setNativeAutostart,
  setNativePluginEnabled,
  showFlyoverWindow,
  showReminderWindow,
  showStickyNoteWindow,
  uninstallNativePlugin
} from "./lib/native";
import {
  minutesUntilNextReminder,
  nextReminderCopy,
  shouldTriggerReminder,
  type ReminderConfig
} from "./lib/reminders";

type TabId = "dashboard" | "widgets" | "notes" | "settings";
type ReminderKind = "hydration" | "standup";
type OverlayRoute =
  | { kind: "control" }
  | { kind: "flight"; message: string }
  | { kind: "reminder"; reminder: ReminderKind }
  | { kind: "note"; noteId: string };

interface NoteItem {
  id: string;
  title: string;
  body: string;
  color: "sunbeam" | "mint" | "coral" | "sky";
  x: number;
  y: number;
  pinned: boolean;
  updatedAt: string;
}

interface AppSettings {
  quietMode: boolean;
  workStart: string;
  workEnd: string;
  animationLevel: number;
  autostart: boolean;
}

interface FlyoverToast {
  id: string;
  message: string;
}

const STORAGE_KEYS = {
  widgets: "working-kit.widgets",
  notes: "working-kit.notes",
  settings: "working-kit.settings",
  hydration: "working-kit.reminder.hydration",
  standup: "working-kit.reminder.standup"
} as const;

const defaultSettings: AppSettings = {
  quietMode: false,
  workStart: "09:30",
  workEnd: "18:30",
  animationLevel: 72,
  autostart: false
};

const bootReminderBaseline = new Date().toISOString();

const defaultHydration: ReminderConfig = {
  enabled: true,
  intervalMinutes: 50,
  lastTriggeredAt: bootReminderBaseline
};

const defaultStandup: ReminderConfig = {
  enabled: true,
  intervalMinutes: 80,
  lastTriggeredAt: bootReminderBaseline
};

const initialNotes: NoteItem[] = [
  {
    id: "note-1",
    title: "今天别忘了",
    body: "把会议结论收一下，顺手给未来的自己留条路。",
    color: "sunbeam",
    x: 28,
    y: 34,
    pinned: true,
    updatedAt: new Date().toISOString()
  }
];

export function App() {
  const route = useOverlayRoute();
  useOverlayDocumentMode(route.kind !== "control");

  if (route.kind === "flight") {
    return <DesktopFlightOverlay message={route.message} />;
  }
  if (route.kind === "reminder") {
    return <DesktopReminderOverlay kind={route.reminder} />;
  }
  if (route.kind === "note") {
    return <DesktopNoteOverlay noteId={route.noteId} />;
  }

  return <ControlCenter />;
}

function ControlCenter() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [localPlugins, setLocalPlugins] = useState<WidgetInstallRecord[]>(() => loadJson(STORAGE_KEYS.widgets, []));
  const [notes, setNotes] = useState<NoteItem[]>(() => loadJson(STORAGE_KEYS.notes, initialNotes));
  const [settings, setSettings] = useState<AppSettings>(() => loadJson(STORAGE_KEYS.settings, defaultSettings));
  const [hydration, setHydration] = useState<ReminderConfig>(() => loadJson(STORAGE_KEYS.hydration, defaultHydration));
  const [standup, setStandup] = useState<ReminderConfig>(() => loadJson(STORAGE_KEYS.standup, defaultStandup));
  const [flyovers, setFlyovers] = useState<FlyoverToast[]>([]);
  const [hydrationVisible, setHydrationVisible] = useState(false);
  const [standupVisible, setStandupVisible] = useState(false);
  const [drag, setDrag] = useState<{ id: string; offsetX: number; offsetY: number } | null>(null);

  const allWidgets = useMemo(() => mergeWidgets(builtInWidgetRecords, localPlugins), [localPlugins]);
  const enabledCount = allWidgets.filter((widget) => widget.enabled).length;
  const nativeAvailable = isTauriRuntime();

  useEffect(() => saveJson(STORAGE_KEYS.widgets, localPlugins), [localPlugins]);
  useEffect(() => saveJson(STORAGE_KEYS.notes, notes), [notes]);
  useEffect(() => saveJson(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => saveJson(STORAGE_KEYS.hydration, hydration), [hydration]);
  useEffect(() => saveJson(STORAGE_KEYS.standup, standup), [standup]);

  useEffect(() => {
    if (!nativeAvailable) return;

    void listNativePlugins().then((plugins) => {
      setLocalPlugins((current) => mergeWidgets(current, plugins.filter((plugin) => !plugin.builtIn)));
    });
    void getNativeAutostart().then((enabled) => {
      setSettings((current) => ({ ...current, autostart: enabled }));
    });
  }, [nativeAvailable]);

  useEffect(() => {
    const tick = () => {
      if (settings.quietMode) return;
      if (shouldTriggerReminder(hydration)) {
        void revealReminder("hydration");
        setHydration((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
        void notify("Working Kit", "喝一口水，给脑子加点缓冲区。");
      }
      if (shouldTriggerReminder(standup)) {
        void revealReminder("standup");
        setStandup((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
        void notify("Working Kit", "站起来活动两分钟，肩颈会感谢你。");
      }
    };

    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [hydration, settings.quietMode, standup]);

  useEffect(() => {
    if (!drag) return;

    const onMove = (event: PointerEvent) => {
      setNotes((current) =>
        current.map((note) =>
          note.id === drag.id
            ? {
                ...note,
                x: Math.max(8, Math.min(780, event.clientX - drag.offsetX)),
                y: Math.max(8, Math.min(380, event.clientY - drag.offsetY)),
                updatedAt: new Date().toISOString()
              }
            : note
        )
      );
    };
    const onUp = () => setDrag(null);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [drag]);

  const startFlyover = (message = "先别急，保存一下手头工作") => {
    if (nativeAvailable) {
      void showFlyoverWindow(message);
      return;
    }

    showLocalFlyover(message);
  };

  const showLocalFlyover = (message: string) => {
    const toast = { id: crypto.randomUUID(), message };
    setFlyovers((current) => [...current, toast]);
    window.setTimeout(() => setFlyovers((current) => current.filter((item) => item.id !== toast.id)), 8_600);
  };

  const revealReminder = async (kind: ReminderKind) => {
    if (nativeAvailable && await showReminderWindow(kind)) return;

    if (kind === "hydration") {
      setHydrationVisible(true);
    } else {
      setStandupVisible(true);
    }
  };

  const importDemoPlugin = () => {
    const demo = createDemoPluginRecord();
    setLocalPlugins((current) => mergeWidgets(current, [demo]));
  };

  const importNativePlugin = async (kind: "folder" | "zip") => {
    const plugin = await installNativePluginFromPath(kind);
    if (plugin) setLocalPlugins((current) => mergeWidgets(current, [plugin]));
  };

  const toggleWidget = async (widget: WidgetInstallRecord) => {
    const enabled = !widget.enabled;
    if (!widget.builtIn) await setNativePluginEnabled(widget.manifest.id, enabled);
    setLocalPlugins((current) =>
      widget.builtIn
        ? current
        : current.map((plugin) => (plugin.manifest.id === widget.manifest.id ? { ...plugin, enabled } : plugin))
    );
    if (widget.builtIn) {
      const builtInOverride = { ...widget, enabled, builtIn: true, source: "built-in" as const };
      setLocalPlugins((current) => mergeWidgets(current, [builtInOverride]));
    }
  };

  const uninstallWidget = async (widget: WidgetInstallRecord) => {
    if (widget.builtIn) return;
    await uninstallNativePlugin(widget.manifest.id);
    setLocalPlugins((current) => current.filter((plugin) => plugin.manifest.id !== widget.manifest.id));
  };

  const addNote = () => {
    setNotes((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        title: "新便签",
        body: "写点什么，先不用完美。",
        color: ["mint", "coral", "sky", "sunbeam"][current.length % 4] as NoteItem["color"],
        x: 72 + current.length * 28,
        y: 70 + current.length * 22,
        pinned: false,
        updatedAt: new Date().toISOString()
      }
    ]);
  };

  const updateNote = (id: string, patch: Partial<NoteItem>) => {
    setNotes((current) =>
      current.map((note) => (note.id === id ? { ...note, ...patch, updatedAt: new Date().toISOString() } : note))
    );
  };

  const deleteNote = (id: string) => {
    setNotes((current) => current.filter((note) => note.id !== id));
  };

  const pinNoteToDesktop = (note: NoteItem) => {
    if (!nativeAvailable) return;
    void showStickyNoteWindow(note.id, note.x + 340, note.y + 140);
  };

  const updateAutostart = async (enabled: boolean) => {
    setSettings((current) => ({ ...current, autostart: enabled }));
    await setNativeAutostart(enabled);
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <Sparkles size={18} />
          </div>
          <div>
            <strong>Working Kit</strong>
            <span>桌面小挂件平台</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="主导航">
          <NavButton active={activeTab === "dashboard"} icon={<BellRing size={18} />} label="今日" onClick={() => setActiveTab("dashboard")} />
          <NavButton active={activeTab === "widgets"} icon={<PackagePlus size={18} />} label="挂件" onClick={() => setActiveTab("widgets")} />
          <NavButton active={activeTab === "notes"} icon={<StickyNote size={18} />} label="便签" onClick={() => setActiveTab("notes")} />
          <NavButton active={activeTab === "settings"} icon={<Settings size={18} />} label="设置" onClick={() => setActiveTab("settings")} />
        </nav>

        <div className="sidebar-status">
          <div>
            <span className="status-dot" />
            {nativeAvailable ? "Tauri 桌面运行中" : "Web 预览模式"}
          </div>
          <small>{enabledCount} 个挂件启用</small>
        </div>
      </aside>

      <main className="workspace">
        {activeTab === "dashboard" && (
          <Dashboard
            hydration={hydration}
            standup={standup}
            settings={settings}
            onFlyover={startFlyover}
            onHydrationNow={() => {
              void revealReminder("hydration");
              setHydration((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
            }}
            onStandupNow={() => {
              void revealReminder("standup");
              setStandup((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
            }}
          />
        )}

        {activeTab === "widgets" && (
          <WidgetManager
            widgets={allWidgets}
            onImportDemo={importDemoPlugin}
            onImportNative={importNativePlugin}
            onToggle={toggleWidget}
            onUninstall={uninstallWidget}
          />
        )}

        {activeTab === "notes" && (
          <NotesBoard
            notes={notes}
            onAdd={addNote}
            onDelete={deleteNote}
            onDragStart={(id, event) => {
              const target = event.currentTarget.closest(".note-card") as HTMLElement | null;
              const rect = target?.getBoundingClientRect();
              setDrag({
                id,
                offsetX: rect ? event.clientX - rect.left : 12,
                offsetY: rect ? event.clientY - rect.top : 12
              });
            }}
            onPinDesktop={pinNoteToDesktop}
            onUpdate={updateNote}
          />
        )}

        {activeTab === "settings" && (
          <SettingsPanel
            settings={settings}
            hydration={hydration}
            standup={standup}
            onSettingsChange={setSettings}
            onAutostartChange={updateAutostart}
            onHydrationChange={setHydration}
            onStandupChange={setStandup}
          />
        )}
      </main>

      <FlyoverLayer flyovers={flyovers} />
      {hydrationVisible && <ReminderToast kind="hydration" onClose={() => setHydrationVisible(false)} />}
      {standupVisible && <ReminderToast kind="standup" onClose={() => setStandupVisible(false)} />}
    </div>
  );
}

function useOverlayRoute(): OverlayRoute {
  const [route, setRoute] = useState<OverlayRoute>(() => parseOverlayRoute());

  useEffect(() => {
    const onHashChange = () => setRoute(parseOverlayRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return route;
}

function useOverlayDocumentMode(enabled: boolean) {
  useEffect(() => {
    document.documentElement.classList.toggle("overlay-document", enabled);
    document.body.classList.toggle("overlay-document", enabled);

    return () => {
      document.documentElement.classList.remove("overlay-document");
      document.body.classList.remove("overlay-document");
    };
  }, [enabled]);
}

function parseOverlayRoute(): OverlayRoute {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const [path = "", query = ""] = hash.split("?");
  const params = new URLSearchParams(query);
  const parts = path.split("/").filter(Boolean);

  if (parts[0] !== "overlay") return { kind: "control" };
  if (parts[1] === "flight") {
    return { kind: "flight", message: params.get("message") ?? "先别急，保存一下手头工作" };
  }
  if (parts[1] === "reminder" && (parts[2] === "hydration" || parts[2] === "standup")) {
    return { kind: "reminder", reminder: parts[2] };
  }
  if (parts[1] === "note" && parts[2]) {
    return { kind: "note", noteId: parts[2] };
  }

  return { kind: "control" };
}

function DesktopFlightOverlay({ message }: { message: string }) {
  useEffect(() => {
    const timer = window.setTimeout(() => void closeCurrentWindow(), 8_400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="desktop-overlay desktop-flight-overlay" aria-live="polite">
      <div className="desktop-flight" onAnimationEnd={() => void closeCurrentWindow()}>
        <div className="desktop-flight-plane">
          <Plane size={48} />
        </div>
        <div className="desktop-flight-banner">{message}</div>
      </div>
    </main>
  );
}

function DesktopReminderOverlay({ kind }: { kind: ReminderKind }) {
  const hydration = kind === "hydration";

  return (
    <main className="desktop-overlay desktop-reminder-overlay">
      <aside className={`reminder-toast desktop-reminder-card ${hydration ? "hydration-toast" : "standup-toast"}`}>
        <div className="reminder-icon">{hydration ? <Droplets size={24} /> : <Timer size={24} />}</div>
        <div>
          <strong>{hydration ? "喝一口水" : "站起来动动"}</strong>
          <span>{hydration ? "给脑子和杯子都续一下。" : "两分钟就好，别让肩颈加班。"}</span>
        </div>
        <button className="icon-button" onClick={() => void closeCurrentWindow()} title="关闭">
          <X size={16} />
        </button>
      </aside>
    </main>
  );
}

function DesktopNoteOverlay({ noteId }: { noteId: string }) {
  const [note, setNote] = useState<NoteItem>(() => {
    const notes = loadJson(STORAGE_KEYS.notes, initialNotes);
    return notes.find((item) => item.id === noteId) ?? {
      id: noteId,
      title: "桌面便签",
      body: "这个便签已经置顶到桌面上。",
      color: "sunbeam",
      x: 80,
      y: 80,
      pinned: true,
      updatedAt: new Date().toISOString()
    };
  });

  const updateDesktopNote = (patch: Partial<NoteItem>) => {
    const next = { ...note, ...patch, updatedAt: new Date().toISOString() };
    setNote(next);

    const notes = loadJson(STORAGE_KEYS.notes, initialNotes);
    const exists = notes.some((item) => item.id === noteId);
    const nextNotes = exists
      ? notes.map((item) => (item.id === noteId ? next : item))
      : [...notes, next];
    saveJson(STORAGE_KEYS.notes, nextNotes);
  };

  return (
    <main className="desktop-overlay desktop-note-overlay">
      <article className={`desktop-note-card note-${note.color}`}>
        <div className="note-grip desktop-note-grip">
          <Pin size={15} />
          <input
            aria-label="便签标题"
            value={note.title}
            onChange={(event) => updateDesktopNote({ title: event.target.value })}
          />
          <button className="icon-button" onClick={() => updateDesktopNote({ pinned: !note.pinned })} title="置顶状态">
            {note.pinned ? <CheckCircle2 size={15} /> : <Pin size={15} />}
          </button>
          <button className="icon-button" onClick={() => void closeCurrentWindow()} title="关闭便签窗口">
            <X size={15} />
          </button>
          <button
            className="drag-handle"
            onPointerDown={(event) => {
              event.preventDefault();
              void startDesktopWindowDrag();
            }}
            title="拖动便签"
          >
            <GripHorizontal size={15} />
          </button>
        </div>
        <textarea
          aria-label="便签内容"
          value={note.body}
          onChange={(event) => updateDesktopNote({ body: event.target.value })}
        />
        <div className="note-foot">
          <Save size={14} />
          已置顶到桌面
        </div>
      </article>
    </main>
  );
}

async function closeCurrentWindow() {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("close_current_window");
}

async function startDesktopWindowDrag() {
  if (!isTauriRuntime()) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("start_drag_current_window");
}

function Dashboard({
  hydration,
  standup,
  settings,
  onFlyover,
  onHydrationNow,
  onStandupNow
}: {
  hydration: ReminderConfig;
  standup: ReminderConfig;
  settings: AppSettings;
  onFlyover: (message?: string) => void;
  onHydrationNow: () => void;
  onStandupNow: () => void;
}) {
  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Workday cockpit</p>
          <h1>让桌面提醒有一点人味儿</h1>
        </div>
        <button className="primary-action" onClick={() => onFlyover()}>
          <Plane size={18} />
          飞一次
        </button>
      </div>

      <div className="flight-strip">
        <div className="flight-track">
          <div className="mini-plane">
            <Plane size={32} />
          </div>
          <div className="message-ribbon">先别急，保存一下手头工作</div>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="metric-card accent-water">
          <div className="metric-icon">
            <Droplets size={22} />
          </div>
          <span>喝水提醒</span>
          <strong>{nextReminderCopy("hydration", minutesCopy(hydration))}</strong>
          <button className="ghost-button" onClick={onHydrationNow}>
            <Coffee size={16} />
            喝过了
          </button>
        </section>

        <section className="metric-card accent-stand">
          <div className="metric-icon">
            <Timer size={22} />
          </div>
          <span>站立提醒</span>
          <strong>{nextReminderCopy("standup", minutesCopy(standup))}</strong>
          <button className="ghost-button" onClick={onStandupNow}>
            <CheckCircle2 size={16} />
            活动一下
          </button>
        </section>

        <section className="metric-card accent-focus">
          <div className="metric-icon">
            <Bell size={22} />
          </div>
          <span>免打扰</span>
          <strong>{settings.quietMode ? "已开启" : "未开启"}</strong>
          <small>{settings.workStart} - {settings.workEnd}</small>
        </section>
      </div>
    </section>
  );
}

function WidgetManager({
  widgets,
  onImportDemo,
  onImportNative,
  onToggle,
  onUninstall
}: {
  widgets: WidgetInstallRecord[];
  onImportDemo: () => void;
  onImportNative: (kind: "folder" | "zip") => void;
  onToggle: (widget: WidgetInstallRecord) => void;
  onUninstall: (widget: WidgetInstallRecord) => void;
}) {
  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Widget registry</p>
          <h1>挂件可装、可停、可卸</h1>
        </div>
        <div className="toolbar">
          <button className="secondary-action" onClick={onImportDemo}>
            <PackagePlus size={17} />
            示例插件
          </button>
          <button className="secondary-action" onClick={() => onImportNative("folder")}>
            <Upload size={17} />
            文件夹
          </button>
          <button className="primary-action" onClick={() => onImportNative("zip")}>
            <Upload size={17} />
            ZIP
          </button>
        </div>
      </div>

      <div className="widget-grid">
        {widgets.map((widget) => (
          <article className="widget-card" key={widget.manifest.id}>
            <div className="widget-card-head">
              <div className="widget-avatar">
                {iconForWidget(widget.manifest.icon)}
              </div>
              <div>
                <strong>{widget.manifest.name}</strong>
                <span>{widget.manifest.version} · {widget.source}</span>
              </div>
            </div>
            <p>{widget.manifest.description}</p>
            <div className="permission-row">
              {widget.manifest.permissions.map((permission) => (
                <span key={permission}>{permission}</span>
              ))}
            </div>
            <div className="widget-actions">
              <button className={widget.enabled ? "toggle-on" : "toggle-off"} onClick={() => onToggle(widget)}>
                {widget.enabled ? <Pause size={16} /> : <Play size={16} />}
                {widget.enabled ? "暂停" : "启用"}
              </button>
              <button className="icon-button" disabled={widget.builtIn} title="卸载挂件" onClick={() => onUninstall(widget)}>
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function NotesBoard({
  notes,
  onAdd,
  onDelete,
  onDragStart,
  onPinDesktop,
  onUpdate
}: {
  notes: NoteItem[];
  onAdd: () => void;
  onDelete: (id: string) => void;
  onDragStart: (id: string, event: ReactPointerEvent<HTMLDivElement>) => void;
  onPinDesktop: (note: NoteItem) => void;
  onUpdate: (id: string, patch: Partial<NoteItem>) => void;
}) {
  return (
    <section className="page-stack note-page">
      <div className="topbar">
        <div>
          <p className="eyebrow">Sticky notes</p>
          <h1>把脑内小纸条放到桌面上</h1>
        </div>
        <button className="primary-action" onClick={onAdd}>
          <Plus size={18} />
          新便签
        </button>
      </div>

      <div className="notes-board">
        {notes.map((note) => (
          <article className={`note-card note-${note.color}`} key={note.id} style={{ left: note.x, top: note.y }}>
            <div className="note-grip" onPointerDown={(event) => onDragStart(note.id, event)}>
              <Pin size={15} />
              <input
                aria-label="便签标题"
                value={note.title}
                onChange={(event) => onUpdate(note.id, { title: event.target.value })}
              />
              <button className="icon-button" onClick={() => onUpdate(note.id, { pinned: !note.pinned })}>
                {note.pinned ? <CheckCircle2 size={15} /> : <Pin size={15} />}
              </button>
              <button className="icon-button" onClick={() => onPinDesktop(note)} title="置顶到桌面">
                <StickyNote size={15} />
              </button>
              <button className="icon-button" onClick={() => onDelete(note.id)}>
                <X size={15} />
              </button>
            </div>
            <textarea
              aria-label="便签内容"
              value={note.body}
              onChange={(event) => onUpdate(note.id, { body: event.target.value })}
            />
            <div className="note-foot">
              <Save size={14} />
              {new Date(note.updatedAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function SettingsPanel({
  settings,
  hydration,
  standup,
  onSettingsChange,
  onAutostartChange,
  onHydrationChange,
  onStandupChange
}: {
  settings: AppSettings;
  hydration: ReminderConfig;
  standup: ReminderConfig;
  onSettingsChange: (settings: AppSettings) => void;
  onAutostartChange: (enabled: boolean) => void;
  onHydrationChange: (config: ReminderConfig) => void;
  onStandupChange: (config: ReminderConfig) => void;
}) {
  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Preferences</p>
          <h1>把提醒调成刚刚好</h1>
        </div>
      </div>

      <div className="settings-grid">
        <section className="settings-panel">
          <h2><ShieldCheck size={18} /> 全局</h2>
          <ToggleRow
            checked={settings.quietMode}
            icon={<Bell size={17} />}
            label="免打扰"
            onChange={(checked) => onSettingsChange({ ...settings, quietMode: checked })}
          />
          <ToggleRow
            checked={settings.autostart}
            icon={<Power size={17} />}
            label="开机启动"
            onChange={onAutostartChange}
          />
          <label className="field-row">
            <Clock size={17} />
            工作开始
            <input
              type="time"
              value={settings.workStart}
              onChange={(event) => onSettingsChange({ ...settings, workStart: event.target.value })}
            />
          </label>
          <label className="field-row">
            <Clock size={17} />
            工作结束
            <input
              type="time"
              value={settings.workEnd}
              onChange={(event) => onSettingsChange({ ...settings, workEnd: event.target.value })}
            />
          </label>
        </section>

        <section className="settings-panel">
          <h2><Droplets size={18} /> 提醒节奏</h2>
          <RangeRow
            label="喝水间隔"
            value={hydration.intervalMinutes}
            min={20}
            max={120}
            suffix="分钟"
            onChange={(value) => onHydrationChange({ ...hydration, intervalMinutes: value })}
          />
          <RangeRow
            label="站立间隔"
            value={standup.intervalMinutes}
            min={30}
            max={150}
            suffix="分钟"
            onChange={(value) => onStandupChange({ ...standup, intervalMinutes: value })}
          />
          <RangeRow
            label="动画强度"
            value={settings.animationLevel}
            min={20}
            max={100}
            suffix="%"
            onChange={(value) => onSettingsChange({ ...settings, animationLevel: value })}
          />
          <ToggleRow
            checked={hydration.enabled}
            icon={<Droplets size={17} />}
            label="喝水提醒"
            onChange={(checked) => onHydrationChange({ ...hydration, enabled: checked })}
          />
          <ToggleRow
            checked={standup.enabled}
            icon={<Timer size={17} />}
            label="站立提醒"
            onChange={(checked) => onStandupChange({ ...standup, enabled: checked })}
          />
        </section>
      </div>
    </section>
  );
}

function ReminderToast({ kind, onClose }: { kind: ReminderKind; onClose: () => void }) {
  const hydration = kind === "hydration";

  return (
    <aside className={`reminder-toast ${hydration ? "hydration-toast" : "standup-toast"}`}>
      <div className="reminder-icon">{hydration ? <Droplets size={24} /> : <Timer size={24} />}</div>
      <div>
        <strong>{hydration ? "喝一口水" : "站起来动动"}</strong>
        <span>{hydration ? "给脑子和杯子都续一下。" : "两分钟就好，别让肩颈加班。"}</span>
      </div>
      <button className="icon-button" onClick={onClose}>
        <X size={16} />
      </button>
    </aside>
  );
}

function FlyoverLayer({ flyovers }: { flyovers: FlyoverToast[] }) {
  return (
    <div className="flyover-layer" aria-live="polite">
      {flyovers.map((flyover) => (
        <div className="flyover" key={flyover.id}>
          <div className="flyover-plane">
            <Plane size={42} />
          </div>
          <div className="flyover-banner">{flyover.message}</div>
        </div>
      ))}
    </div>
  );
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button className={active ? "nav-button active" : "nav-button"} onClick={onClick}>
      {icon}
      {label}
    </button>
  );
}

function ToggleRow({
  checked,
  icon,
  label,
  onChange
}: {
  checked: boolean;
  icon: ReactNode;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <span>{icon}{label}</span>
      <input checked={checked} type="checkbox" onChange={(event) => onChange(event.target.checked)} />
      <i />
    </label>
  );
}

function RangeRow({
  label,
  value,
  min,
  max,
  suffix,
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="range-row">
      <span>{label}</span>
      <input type="range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} />
      <strong>{value}{suffix}</strong>
    </label>
  );
}

function iconForWidget(icon: string) {
  if (icon.includes("droplet")) return <Droplets size={22} />;
  if (icon.includes("note")) return <StickyNote size={22} />;
  if (icon.includes("standing")) return <Timer size={22} />;
  return <Plane size={22} />;
}

function minutesCopy(config: ReminderConfig) {
  return minutesUntilNextReminder(config);
}

function mergeWidgets(base: WidgetInstallRecord[], incoming: WidgetInstallRecord[]): WidgetInstallRecord[] {
  const map = new Map<string, WidgetInstallRecord>();
  for (const widget of base) map.set(widget.manifest.id, widget);
  for (const widget of incoming) map.set(widget.manifest.id, widget);
  return [...map.values()];
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value));
}
