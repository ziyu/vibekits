import { useEffect, useMemo, useState } from "react";
import { BellRing, PackagePlus, Settings, Sparkles, StickyNote } from "lucide-react";
import { builtInWidgetRecords } from "@working-kit/builtin-widgets";
import type { WidgetInstallRecord } from "@working-kit/shared";
import { NavButton } from "../components/NavButton";
import { FlyoverLayer, ReminderToast } from "../components/TransientOverlays";
import {
  defaultHydration,
  defaultSettings,
  defaultStandup,
  initialNotes,
  STORAGE_KEYS
} from "../constants";
import { Dashboard } from "../features/dashboard/Dashboard";
import { NotesBoard } from "../features/notes/NotesBoard";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { WidgetManager } from "../features/widgets/WidgetManager";
import { createDemoPluginRecord } from "../lib/demoPlugin";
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
} from "../lib/native";
import { shouldTriggerReminder, type ReminderConfig } from "../lib/reminders";
import { loadJson, saveJson } from "../lib/storage";
import type { AppSettings, FlyoverToast, NoteItem, ReminderKind, TabId } from "../types";

export function ControlCenter() {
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

function mergeWidgets(base: WidgetInstallRecord[], incoming: WidgetInstallRecord[]): WidgetInstallRecord[] {
  const map = new Map<string, WidgetInstallRecord>();
  for (const widget of base) map.set(widget.manifest.id, widget);
  for (const widget of incoming) map.set(widget.manifest.id, widget);
  return [...map.values()];
}
