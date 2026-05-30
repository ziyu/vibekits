export type TabId = "dashboard" | "widgets" | "notes" | "settings";
export type ReminderKind = "hydration" | "standup";

export type OverlayRoute =
  | { kind: "control" }
  | { kind: "flight"; message: string }
  | { kind: "reminder"; reminder: ReminderKind }
  | { kind: "note"; noteId: string };

export interface NoteItem {
  id: string;
  title: string;
  body: string;
  color: "sunbeam" | "mint" | "coral" | "sky";
  x: number;
  y: number;
  pinned: boolean;
  updatedAt: string;
}

export interface AppSettings {
  quietMode: boolean;
  workStart: string;
  workEnd: string;
  animationLevel: number;
  autostart: boolean;
}

export interface FlyoverToast {
  id: string;
  message: string;
}
