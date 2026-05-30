import type { WidgetInstallRecord, WidgetManifest } from "@working-kit/shared";

export const flightPromptManifest: WidgetManifest = {
  id: "com.workingkit.flight-prompt",
  name: "飞机提示",
  version: "1.0.0",
  description: "让一句轻松的提醒从屏幕中间飞过去。",
  author: "Working Kit",
  entry: "flight.html",
  icon: "plane",
  permissions: ["overlay", "schedule", "settings", "notification"],
  defaultWindow: {
    kind: "overlay",
    width: 760,
    height: 180,
    position: "center-flyover",
    transparent: true,
    clickThrough: true
  },
  settingsSchema: {
    message: { type: "string", default: "先别急，保存一下手头工作" },
    speed: { type: "number", default: 12 },
    intervalMinutes: { type: "number", default: 45 }
  }
};

export const hydrationManifest: WidgetManifest = {
  id: "com.workingkit.hydration",
  name: "喝水提醒",
  version: "1.0.0",
  description: "在左下角轻轻提醒你喝一口水。",
  author: "Working Kit",
  entry: "hydration.html",
  icon: "droplets",
  permissions: ["overlay", "schedule", "storage", "notification", "settings"],
  defaultWindow: {
    kind: "overlay",
    width: 320,
    height: 132,
    position: "bottom-left",
    transparent: true,
    clickThrough: false
  },
  settingsSchema: {
    intervalMinutes: { type: "number", default: 50 },
    tone: { type: "string", default: "gentle" }
  }
};

export const standupManifest: WidgetManifest = {
  id: "com.workingkit.standup",
  name: "站立提醒",
  version: "1.0.0",
  description: "长时间工作后提醒你站起来活动一下。",
  author: "Working Kit",
  entry: "standup.html",
  icon: "person-standing",
  permissions: ["overlay", "schedule", "storage", "notification", "settings"],
  defaultWindow: {
    kind: "overlay",
    width: 360,
    height: 156,
    position: "bottom-right",
    transparent: true,
    clickThrough: false
  },
  settingsSchema: {
    intervalMinutes: { type: "number", default: 80 },
    snoozeMinutes: { type: "number", default: 10 }
  }
};

export const stickyNotesManifest: WidgetManifest = {
  id: "com.workingkit.sticky-notes",
  name: "桌面便签",
  version: "1.0.0",
  description: "快速写下待办、灵感和工作碎片。",
  author: "Working Kit",
  entry: "notes.html",
  icon: "sticky-note",
  permissions: ["overlay", "storage", "settings"],
  defaultWindow: {
    kind: "note",
    width: 300,
    height: 240,
    position: "freeform",
    transparent: false,
    clickThrough: false
  },
  settingsSchema: {
    color: { type: "string", default: "sunbeam" },
    pinOnTop: { type: "boolean", default: true }
  }
};

export const builtInWidgetManifests = [
  flightPromptManifest,
  hydrationManifest,
  standupManifest,
  stickyNotesManifest
] as const satisfies readonly WidgetManifest[];

export const builtInWidgetRecords: WidgetInstallRecord[] = builtInWidgetManifests.map((manifest) => ({
  manifest,
  source: "built-in",
  enabled: true,
  installedAt: "built-in",
  builtIn: true
}));

export const builtInDefaultSettings: Record<string, Record<string, unknown>> = {
  [flightPromptManifest.id]: {
    message: "先别急，保存一下手头工作",
    speed: 12,
    intervalMinutes: 45
  },
  [hydrationManifest.id]: {
    intervalMinutes: 50,
    tone: "gentle"
  },
  [standupManifest.id]: {
    intervalMinutes: 80,
    snoozeMinutes: 10
  },
  [stickyNotesManifest.id]: {
    color: "sunbeam",
    pinOnTop: true
  }
};
