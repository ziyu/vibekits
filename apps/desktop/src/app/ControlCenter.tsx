import { useCallback, useEffect, useMemo, useState } from "react";
import { BellRing, PackagePlus, Settings, Sparkles, X } from "lucide-react";
import type { WidgetInstallRecord } from "@working-kit/shared";
import type { WidgetHostInfo, WidgetOverlayInstance } from "@working-kit/widget-sdk";
import { NavButton } from "../components/NavButton";
import { defaultSettings, STORAGE_KEYS } from "../constants";
import { Dashboard } from "../features/dashboard/Dashboard";
import { SettingsPanel } from "../features/settings/SettingsPanel";
import { WidgetManager } from "../features/widgets/WidgetManager";
import {
  getNativeAutostart,
  installNativePluginFromPath,
  isTauriRuntime,
  listNativePlugins,
  reloadNativePlugin,
  setNativeAutostart,
  setNativePluginEnabled,
  syncNativePreinstalledWidgets,
  uninstallNativePlugin
} from "../lib/native";
import { loadJson, saveJson } from "../lib/storage";
import type { AppSettings, TabId } from "../types";
import {
  getWidgetTabs,
  openWidgetSurface,
  renderSlot,
  renderWidgetOverlayInstance,
  resolveWidgets,
  WidgetSurface,
  type ResolvedWidget,
  type WidgetRenderContext
} from "../widgets/registry";
import { createDesktopWidgetRuntime } from "../widgets/runtime";

export function ControlCenter() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [localPlugins, setLocalPlugins] = useState<WidgetInstallRecord[]>(() => loadJson(STORAGE_KEYS.widgets, []));
  const [settings, setSettings] = useState<AppSettings>(() => loadJson(STORAGE_KEYS.settings, defaultSettings));
  const [widgetManagerNotice, setWidgetManagerNotice] = useState<string | null>(null);
  const [webOverlays, setWebOverlays] = useState<WidgetOverlayInstance[]>([]);
  const [surfacePreview, setSurfacePreview] = useState<{
    widget: ResolvedWidget;
    contribution?: ResolvedWidget["contributions"][number];
  } | null>(null);

  const allWidgets = useMemo(() => localPlugins, [localPlugins]);
  const enabledWidgetIds = useMemo(
    () => new Set(allWidgets.filter((widget) => widget.enabled).map((widget) => widget.manifest.id)),
    [allWidgets]
  );
  const enabledCount = allWidgets.filter((widget) => widget.enabled).length;
  const nativeAvailable = isTauriRuntime();

  useEffect(() => saveJson(STORAGE_KEYS.widgets, localPlugins), [localPlugins]);
  useEffect(() => saveJson(STORAGE_KEYS.settings, settings), [settings]);

  useEffect(() => {
    if (!nativeAvailable) return;

    void syncNativePreinstalledWidgets()
      .then(() => listNativePlugins())
      .then((plugins) => setLocalPlugins(plugins));
    void getNativeAutostart().then((enabled) => {
      setSettings((current) => ({ ...current, autostart: enabled }));
    });
  }, [nativeAvailable]);

  const hostInfo = useMemo<WidgetHostInfo>(
    () => ({
      nativeAvailable,
      globalSettings: { ...settings }
    }),
    [nativeAvailable, settings]
  );

  const addWebOverlay = useCallback((overlay: WidgetOverlayInstance) => {
    setWebOverlays((current) => [...current.filter((item) => item.overlayId !== overlay.overlayId), overlay]);
  }, []);

  const closeWebOverlay = useCallback((overlayId: string) => {
    setWebOverlays((current) => current.filter((item) => item.overlayId !== overlayId));
  }, []);

  const renderContext = useMemo<WidgetRenderContext>(
    () => ({
      enabledWidgetIds,
      getRuntime: (widgetId) =>
        createDesktopWidgetRuntime({
          widgetId,
          host: hostInfo,
          onWebOverlay: addWebOverlay,
          onCloseWebOverlay: closeWebOverlay
        })
    }),
    [addWebOverlay, closeWebOverlay, enabledWidgetIds, hostInfo]
  );
  const resolvedWidgets = useMemo(() => resolveWidgets(allWidgets, renderContext), [allWidgets, renderContext]);

  const importNativePlugin = async (kind: "folder" | "zip") => {
    try {
      const plugin = await installNativePluginFromPath(kind);
      if (plugin) {
        setLocalPlugins((current) => mergeWidgets(current, [plugin]));
        setWidgetManagerNotice(`已安装 ${plugin.manifest.name}`);
      }
    } catch (error) {
      console.warn("Failed to import widget", error);
      setWidgetManagerNotice(`安装失败：${formatError(error)}`);
    }
  };

  const reloadWidget = async (widget: WidgetInstallRecord) => {
    if (!nativeAvailable || widget.source === "preinstalled-zip") return;
    try {
      const plugin = await reloadNativePlugin(widget.manifest.id);
      if (plugin) {
        setLocalPlugins((current) => mergeWidgets(current, [plugin]));
        setWidgetManagerNotice(`已重载 ${plugin.manifest.name}`);
      }
    } catch (error) {
      console.warn("Failed to reload widget", error);
      setWidgetManagerNotice(`重载失败：${formatError(error)}`);
    }
  };

  const toggleWidget = async (widget: WidgetInstallRecord) => {
    const enabled = !widget.enabled;
    if (nativeAvailable) await setNativePluginEnabled(widget.manifest.id, enabled);
    setLocalPlugins((current) =>
      current.map((plugin) => (plugin.manifest.id === widget.manifest.id ? { ...plugin, enabled } : plugin))
    );
  };

  const uninstallWidget = async (widget: WidgetInstallRecord) => {
    if (widget.source === "preinstalled-zip") return;
    if (nativeAvailable) await uninstallNativePlugin(widget.manifest.id);
    setLocalPlugins((current) => current.filter((plugin) => plugin.manifest.id !== widget.manifest.id));
  };

  const updateAutostart = async (enabled: boolean) => {
    setSettings((current) => ({ ...current, autostart: enabled }));
    await setNativeAutostart(enabled);
  };

  const openWidget = useCallback(async (
    widget: ResolvedWidget,
    contribution?: ResolvedWidget["contributions"][number]
  ) => {
    try {
      const opened = await openWidgetSurface(widget, contribution);
      if (!opened) setSurfacePreview({ widget, contribution });
    } catch (error) {
      console.warn("Failed to open widget surface", error);
      setSurfacePreview({ widget, contribution });
    }
  }, []);

  const widgetTabs = getWidgetTabs(resolvedWidgets, renderContext);
  const activeWidgetTab = widgetTabs.find((tab) => tab.id === activeTab);
  const widgetDashboardHeroes = renderSlot(resolvedWidgets, "dashboard.hero", renderContext, openWidget);
  const widgetDashboardCards = renderSlot(resolvedWidgets, "dashboard.card", renderContext, openWidget);
  const widgetSettingsSections = renderSlot(resolvedWidgets, "settings.section", renderContext, openWidget);
  const widgetBackgrounds = renderSlot(resolvedWidgets, "background", renderContext, openWidget);

  useEffect(() => {
    const isCoreTab = activeTab === "dashboard" || activeTab === "widgets" || activeTab === "settings";
    if (!isCoreTab && !activeWidgetTab) setActiveTab("dashboard");
  }, [activeTab, activeWidgetTab]);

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
          {widgetTabs.map((tab) => (
            <NavButton
              active={activeTab === tab.id}
              icon={tab.icon}
              key={tab.id}
              label={tab.label}
              onClick={() => setActiveTab(tab.id)}
            />
          ))}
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
            settings={settings}
            widgetCards={widgetDashboardCards}
            widgetHeroes={widgetDashboardHeroes}
          />
        )}

        {activeTab === "widgets" && (
          <WidgetManager
            notice={widgetManagerNotice}
            widgets={resolvedWidgets}
            onImportNative={importNativePlugin}
            onOpen={openWidget}
            onReload={reloadWidget}
            onToggle={toggleWidget}
            onUninstall={uninstallWidget}
          />
        )}

        {activeTab === "settings" && (
          <SettingsPanel
            settings={settings}
            widgetSections={widgetSettingsSections}
            onSettingsChange={setSettings}
            onAutostartChange={updateAutostart}
          />
        )}

        {activeWidgetTab?.render()}
      </main>

      {widgetBackgrounds}
      {webOverlays.map((overlay) => (
        <div key={overlay.overlayId}>{renderWidgetOverlayInstance(overlay, resolvedWidgets, renderContext)}</div>
      ))}

      {surfacePreview && (
        <div className="external-widget-preview" role="dialog" aria-modal="true">
          <div className="external-widget-preview-panel" style={{ width: surfacePreview.widget.manifest.defaultWindow.width }}>
            <div className="external-widget-preview-bar">
              <strong>{surfacePreview.widget.manifest.name}</strong>
              <button className="icon-button" title="关闭挂件预览" onClick={() => setSurfacePreview(null)}>
                <X size={16} />
              </button>
            </div>
            <div
              className="external-widget-preview-body"
              style={{ height: surfacePreview.widget.manifest.defaultWindow.height }}
            >
              <WidgetSurface
                contribution={surfacePreview.contribution}
                runtime={renderContext.getRuntime(surfacePreview.widget.manifest.id)}
                widget={surfacePreview.widget}
                onClose={() => setSurfacePreview(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function mergeWidgets(base: WidgetInstallRecord[], incoming: WidgetInstallRecord[]): WidgetInstallRecord[] {
  const map = new Map<string, WidgetInstallRecord>();
  for (const widget of base) map.set(widget.manifest.id, widget);
  for (const widget of incoming) map.set(widget.manifest.id, widget);
  return [...map.values()];
}

function formatError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
