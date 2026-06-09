import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../lib/native";

export interface WindowPosition {
  x: number;
  y: number;
}

export async function closeCurrentWindow() {
  if (!isTauriRuntime()) return;
  await invoke("close_current_window");
}

export async function startDesktopWindowDrag() {
  if (!isTauriRuntime()) return;
  await invoke("start_drag_current_window");
}

export async function getCurrentWindowPosition(): Promise<WindowPosition | null> {
  if (!isTauriRuntime()) return null;
  return invoke<WindowPosition>("current_window_position");
}

export async function resizeCurrentWindow(size: { width: number; height: number }) {
  if (!isTauriRuntime()) return;
  await invoke("resize_current_window", size);
}
