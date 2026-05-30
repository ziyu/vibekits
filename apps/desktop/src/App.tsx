import { ControlCenter } from "./app/ControlCenter";
import { defaultSettings, STORAGE_KEYS } from "./constants";
import { useOverlayDocumentMode, useOverlayRoute } from "./hooks/useOverlayRoute";
import { loadJson } from "./lib/storage";
import { isTauriRuntime } from "./lib/native";
import { builtInWidgetRecords, renderWidgetOverlay, type WidgetRenderContext } from "./widgets/registry";
import { createDesktopWidgetRuntime } from "./widgets/runtime";

export function App() {
  const route = useOverlayRoute();
  const settings = loadJson(STORAGE_KEYS.settings, defaultSettings);
  const enabledWidgetIds = new Set(builtInWidgetRecords.filter((widget) => widget.enabled).map((widget) => widget.manifest.id));
  const renderContext: WidgetRenderContext = {
    enabledWidgetIds,
    getRuntime: (widgetId) =>
      createDesktopWidgetRuntime({
        widgetId,
        host: {
          nativeAvailable: isTauriRuntime(),
          globalSettings: { ...settings }
        }
      })
  };
  const overlay = renderWidgetOverlay(route, renderContext);

  useOverlayDocumentMode(Boolean(overlay));
  if (overlay) return overlay;

  return <ControlCenter />;
}
