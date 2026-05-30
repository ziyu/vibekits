import type { ReminderConfig } from "./lib/reminders";
import type { AppSettings, NoteItem } from "./types";

export const STORAGE_KEYS = {
  widgets: "working-kit.widgets",
  notes: "working-kit.notes",
  settings: "working-kit.settings",
  hydration: "working-kit.reminder.hydration",
  standup: "working-kit.reminder.standup"
} as const;

export const defaultSettings: AppSettings = {
  quietMode: false,
  workStart: "09:30",
  workEnd: "18:30",
  animationLevel: 72,
  autostart: false
};

const bootReminderBaseline = new Date().toISOString();

export const defaultHydration: ReminderConfig = {
  enabled: true,
  intervalMinutes: 50,
  lastTriggeredAt: bootReminderBaseline
};

export const defaultStandup: ReminderConfig = {
  enabled: true,
  intervalMinutes: 80,
  lastTriggeredAt: bootReminderBaseline
};

export const initialNotes: NoteItem[] = [
  {
    id: "note-1",
    title: "今天别忘了",
    body: "把会议结论收一下，顺手给未来的自己留条路。",
    color: "sunbeam",
    x: 28,
    y: 34,
    pinned: true,
    updatedAt: new Date().toISOString()
  }
];
