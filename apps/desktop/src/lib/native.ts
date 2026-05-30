import { invoke } from "@tauri-apps/api/core";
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

export async function setNativePluginEnabled(widgetId: string, enabledValue: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_widget_enabled", { widgetId, enabled: enabledValue });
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

export async function showFlyoverWindow(message: string): Promise<boolean> {
  const bounds = getScreenBounds();
  const width = Math.max(bounds.width, 900);
  const height = 180;
  const x = bounds.left;
  const y = bounds.top + Math.max(80, Math.round((bounds.height - height) * 0.44));
  const query = new URLSearchParams({ message }).toString();

  return showNativeOverlay("com.workingkit.flight-prompt", `/overlay/flight?${query}`, width, height, {
    label: `flight-${Date.now()}`,
    x,
    y,
    clickThrough: true,
    transparent: true,
    focused: false
  });
}

export async function showReminderWindow(kind: "hydration" | "standup"): Promise<boolean> {
  const bounds = getScreenBounds();
  const width = 380;
  const height = 124;
  const margin = 24;
  const x = kind === "hydration"
    ? bounds.left + margin
    : bounds.left + bounds.width - width - margin;
  const y = bounds.top + bounds.height - height - margin;

  return showNativeOverlay(`com.workingkit.${kind}`, `/overlay/reminder/${kind}`, width, height, {
    label: `reminder-${kind}`,
    x,
    y,
    clickThrough: false,
    transparent: true,
    focused: false
  });
}

export async function showStickyNoteWindow(noteId: string, x: number, y: number): Promise<boolean> {
  const bounds = getScreenBounds();
  const maxX = Math.max(20, bounds.width - 340);
  const maxY = Math.max(20, bounds.height - 280);
  const clampedX = Math.min(maxX, Math.max(20, Math.round(x)));
  const clampedY = Math.min(maxY, Math.max(20, Math.round(y)));

  return showNativeOverlay("com.workingkit.sticky-notes", `/overlay/note/${noteId}`, 320, 260, {
    label: `note-${noteId}`,
    x: bounds.left + clampedX,
    y: bounds.top + clampedY,
    clickThrough: false,
    transparent: true,
    focused: true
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
