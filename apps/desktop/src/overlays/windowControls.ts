import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "../lib/native";

export async function closeCurrentWindow() {
  if (!isTauriRuntime()) return;
  await invoke("close_current_window");
}

export async function startDesktopWindowDrag() {
  if (!isTauriRuntime()) return;
  await invoke("start_drag_current_window");
}
