import { ControlCenter } from "./app/ControlCenter";
import { useEffect, useMemo, useState } from "react";
import type { WidgetInstallRecord } from "@working-kit/shared";
import { defaultSettings, STORAGE_KEYS } from "./constants";
import { useOverlayDocumentMode, useOverlayRoute } from "./hooks/useOverlayRoute";
import { loadJson } from "./lib/storage";
import { isTauriRuntime, listNativePlugins, syncNativePreinstalledWidgets } from "./lib/native";
import { renderWidgetOverlayRoute, resolveWidgets, type WidgetRenderContext } from "./widgets/registry";
import { createDesktopWidgetRuntime } from "./widgets/runtime";

export function App() {
  const route = useOverlayRoute();
  const [localPlugins, setLocalPlugins] = useState<WidgetInstallRecord[]>(() => loadJson(STORAGE_KEYS.widgets, []));
  const settings = loadJson(STORAGE_KEYS.settings, defaultSettings);
  const nativeAvailable = isTauriRuntime();
  const allWidgets = useMemo(() => localPlugins, [localPlugins]);
  const enabledWidgetIds = useMemo(
    () => new Set(allWidgets.filter((widget) => widget.enabled).map((widget) => widget.manifest.id)),
    [allWidgets]
  );
  const renderContext: WidgetRenderContext = useMemo(
    () => ({
      enabledWidgetIds,
      getRuntime: (widgetId) =>
        createDesktopWidgetRuntime({
          widgetId,
          host: {
            nativeAvailable,
            globalSettings: { ...settings }
          }
        })
    }),
    [enabledWidgetIds, nativeAvailable, settings]
  );
  const resolvedWidgets = useMemo(() => resolveWidgets(allWidgets, renderContext), [allWidgets, renderContext]);
  const overlay = renderWidgetOverlayRoute(route, resolvedWidgets, renderContext);

  useEffect(() => {
    if (!nativeAvailable) return;
    void syncNativePreinstalledWidgets()
      .then(() => listNativePlugins())
      .then((plugins) => setLocalPlugins(plugins));
  }, [nativeAvailable]);

  useOverlayDocumentMode(Boolean(overlay));
  if (overlay) return overlay;

  return <ControlCenter />;
}
