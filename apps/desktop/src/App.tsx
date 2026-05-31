import { ControlCenter } from "./app/ControlCenter";
import { useEffect, useMemo, useState } from "react";
import type { WidgetInstallRecord } from "@working-kit/shared";
import { defaultSettings, STORAGE_KEYS } from "./constants";
import { useOverlayDocumentMode, useOverlayRoute } from "./hooks/useOverlayRoute";
import { loadJson } from "./lib/storage";
import { isTauriRuntime, listNativePlugins } from "./lib/native";
import { builtInWidgetRecords, renderWidgetOverlayRoute, resolveWidgets, type WidgetRenderContext } from "./widgets/registry";
import { createDesktopWidgetRuntime } from "./widgets/runtime";

export function App() {
  const route = useOverlayRoute();
  const [localPlugins, setLocalPlugins] = useState<WidgetInstallRecord[]>(() => loadJson(STORAGE_KEYS.widgets, []));
  const settings = loadJson(STORAGE_KEYS.settings, defaultSettings);
  const nativeAvailable = isTauriRuntime();
  const allWidgets = useMemo(() => mergeWidgets(builtInWidgetRecords, localPlugins), [localPlugins]);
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
    void listNativePlugins().then((plugins) => setLocalPlugins((current) => mergeWidgets(current, plugins.filter((plugin) => !plugin.builtIn))));
  }, [nativeAvailable]);

  useOverlayDocumentMode(Boolean(overlay));
  if (overlay) return overlay;

  return <ControlCenter />;
}

function mergeWidgets(base: WidgetInstallRecord[], incoming: WidgetInstallRecord[]): WidgetInstallRecord[] {
  const map = new Map<string, WidgetInstallRecord>();
  for (const widget of base) map.set(widget.manifest.id, widget);
  for (const widget of incoming) map.set(widget.manifest.id, widget);
  return [...map.values()];
}
