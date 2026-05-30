import type { WidgetCallEnvelope, WidgetPermission } from "@working-kit/shared";

export interface WorkingKitBridge {
  invoke<TResult = unknown, TPayload = unknown>(envelope: WidgetCallEnvelope<TPayload>): Promise<TResult>;
}

export interface WidgetClientOptions {
  widgetId: string;
  bridge?: WorkingKitBridge;
  requestTimeoutMs?: number;
}

export interface WorkingKitWidgetClient {
  storage: {
    get<TValue = unknown>(key: string): Promise<TValue | null>;
    set<TValue = unknown>(key: string, value: TValue): Promise<void>;
    delete(key: string): Promise<void>;
  };
  settings: {
    get<TValue = unknown>(key: string): Promise<TValue | null>;
    set<TValue = unknown>(key: string, value: TValue): Promise<void>;
  };
  schedule: {
    create(payload: SchedulePayload): Promise<void>;
    update(id: string, payload: Partial<SchedulePayload>): Promise<void>;
    cancel(id: string): Promise<void>;
  };
  overlay: {
    show(payload: OverlayPayload): Promise<void>;
    hide(label?: string): Promise<void>;
    move(payload: { label: string; x: number; y: number }): Promise<void>;
    resize(payload: { label: string; width: number; height: number }): Promise<void>;
    setClickThrough(payload: { label: string; enabled: boolean }): Promise<void>;
  };
  notification: {
    send(payload: NotificationPayload): Promise<void>;
  };
}

export interface SchedulePayload {
  id: string;
  title: string;
  everyMinutes: number;
  startsAt?: string;
  quietHours?: { start: string; end: string };
}

export interface OverlayPayload {
  label?: string;
  route: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  clickThrough?: boolean;
}

export interface NotificationPayload {
  title: string;
  body: string;
}

declare global {
  interface Window {
    __WORKING_KIT__?: WorkingKitBridge;
  }
}

export function createWidgetClient(options: WidgetClientOptions): WorkingKitWidgetClient {
  const bridge = options.bridge ?? globalThis.window?.__WORKING_KIT__;
  if (!bridge) {
    throw new Error("Working Kit bridge is not available");
  }

  const call = <TResult, TPayload>(
    capability: WidgetPermission,
    method: string,
    payload: TPayload
  ): Promise<TResult> => bridge.invoke<TResult, TPayload>({
    id: crypto.randomUUID(),
    widgetId: options.widgetId,
    capability,
    method,
    payload
  });

  return {
    storage: {
      get: (key) => call("storage", "get", { key }),
      set: (key, value) => call("storage", "set", { key, value }),
      delete: (key) => call("storage", "delete", { key })
    },
    settings: {
      get: (key) => call("settings", "get", { key }),
      set: (key, value) => call("settings", "set", { key, value })
    },
    schedule: {
      create: (payload) => call("schedule", "create", payload),
      update: (id, payload) => call("schedule", "update", { id, ...payload }),
      cancel: (id) => call("schedule", "cancel", { id })
    },
    overlay: {
      show: (payload) => call("overlay", "show", payload),
      hide: (label) => call("overlay", "hide", { label }),
      move: (payload) => call("overlay", "move", payload),
      resize: (payload) => call("overlay", "resize", payload),
      setClickThrough: (payload) => call("overlay", "setClickThrough", payload)
    },
    notification: {
      send: (payload) => call("notification", "send", payload)
    }
  };
}
