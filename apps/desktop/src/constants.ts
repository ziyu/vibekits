import type { AppSettings } from "./types";

export const STORAGE_KEYS = {
  widgets: "working-kit.widgets",
  settings: "working-kit.settings"
} as const;

export const defaultSettings: AppSettings = {
  quietMode: false,
  workStart: "09:30",
  workEnd: "18:30",
  animationLevel: 72,
  autostart: false
};
