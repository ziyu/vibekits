import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import {
  isPermissionGranted,
  requestPermission,
  sendNotification
} from "@tauri-apps/plugin-notification";
import type { WidgetInstallRecord } from "@working-kit/shared";

export const isTauriRuntime = () => Boolean((globalThis.window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);

export async function listNativePlugins(): Promise<WidgetInstallRecord[]> {
  if (!isTauriRuntime()) return [];
  return invoke<WidgetInstallRecord[]>("list_installed_plugins");
}

export async function syncNativePreinstalledWidgets(): Promise<WidgetInstallRecord[]> {
  if (!isTauriRuntime()) return [];
  return invoke<WidgetInstallRecord[]>("sync_preinstalled_widgets");
}

export async function installNativePluginFromPath(kind: "folder" | "zip"): Promise<WidgetInstallRecord | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open(
    kind === "folder"
      ? {
          title: "选择挂件文件夹",
          directory: true,
          multiple: false
        }
      : {
          title: "选择 .wk-widget.zip",
          directory: false,
          multiple: false,
          filters: [{ name: "Working Kit Widget", extensions: ["zip"] }]
        }
  );
  if (!selected || Array.isArray(selected)) return null;
  return invoke<WidgetInstallRecord>("install_widget_from_path", { path: selected });
}

export async function uninstallNativePlugin(widgetId: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("uninstall_widget", { widgetId });
}

export async function reloadNativePlugin(widgetId: string): Promise<WidgetInstallRecord | null> {
  if (!isTauriRuntime()) return null;
  return invoke<WidgetInstallRecord>("reload_widget_from_source", { widgetId });
}

export async function setNativePluginEnabled(widgetId: string, enabledValue: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_widget_enabled", { widgetId, enabled: enabledValue });
}

interface NativeWidgetEntryDocument {
  html: string;
  basePath: string;
}

export interface WidgetEntryDocument {
  html: string;
  baseUrl: string;
}

export async function readNativeWidgetEntry(widgetId: string, surface = "main"): Promise<WidgetEntryDocument | null> {
  if (!isTauriRuntime()) return null;
  const entry = await invoke<NativeWidgetEntryDocument>("read_widget_entry", { widgetId, surface });
  const baseUrl = convertFileSrc(entry.basePath).replace(/\/?$/, "/");
  return { html: entry.html, baseUrl };
}

export interface NativeOverlayOptions {
  label?: string;
  x?: number;
  y?: number;
  clickThrough?: boolean;
  transparent?: boolean;
  decorations?: boolean;
  resizable?: boolean;
  focused?: boolean;
}

export async function showNativeOverlay(
  widgetId: string,
  route: string,
  width: number,
  height: number,
  options: NativeOverlayOptions = {}
): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  await invoke("create_overlay_window", {
    widgetId,
    route,
    width,
    height,
    x: options.x ?? 120,
    y: options.y ?? 160,
    clickThrough: options.clickThrough ?? true,
    label: options.label,
    transparent: options.transparent ?? true,
    decorations: options.decorations ?? false,
    resizable: options.resizable ?? false,
    focused: options.focused ?? false
  });
  return true;
}

export async function setNativeAutostart(enabledValue: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  if (enabledValue) {
    await enable();
  } else {
    await disable();
  }
}

export async function getNativeAutostart(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return isEnabled();
}

export async function notify(title: string, body: string): Promise<void> {
  if (isTauriRuntime()) {
    let granted = await isPermissionGranted();
    if (!granted) {
      const permission = await requestPermission();
      granted = permission === "granted";
    }
    if (granted) sendNotification({ title, body });
    return;
  }

  if ("Notification" in window) {
    const permission = await Notification.requestPermission();
    if (permission === "granted") new Notification(title, { body });
  }
}
