import type {
  WidgetCallEnvelope,
  WidgetContributionDescriptor,
  WidgetInstallRecord,
  WidgetManifest,
  WidgetPermission,
  WidgetSurfaceManifest
} from "@vibekits/shared";

export interface WidgetHostBridge {
  invoke<TResult = unknown, TPayload = unknown>(envelope: WidgetCallEnvelope<TPayload>): Promise<TResult>;
}

export interface WidgetClientOptions {
  widgetId: string;
  bridge?: WidgetHostBridge;
  requestTimeoutMs?: number;
}

export interface WidgetHostClient {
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
  window: {
    closeCurrent(): Promise<void>;
    positionCurrent(): Promise<{ x: number; y: number } | null>;
    resizeCurrent(size: { width: number; height: number }): Promise<void>;
    startDrag(): Promise<void>;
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

export interface WidgetHostInfo {
  nativeAvailable: boolean;
  globalSettings: Record<string, unknown>;
}

export interface WidgetStorageArea {
  get<TValue>(key: string, fallback: TValue): TValue;
  set<TValue>(key: string, value: TValue): void;
  delete(key: string): void;
}

export interface WidgetOverlayOpenOptions {
  label?: string;
  segments?: string[];
  params?: Record<string, string | number | boolean | null | undefined>;
  window?: {
    width: number;
    height: number;
    x?: number;
    y?: number;
    clickThrough?: boolean;
    transparent?: boolean;
    decorations?: boolean;
    resizable?: boolean;
    focused?: boolean;
  };
}

export interface WidgetOverlayInstance {
  overlayId: string;
  widgetId: string;
  surface: string;
  segments: string[];
  params: URLSearchParams;
}

export interface WidgetOverlayService {
  open(surface: string, options?: WidgetOverlayOpenOptions): Promise<string>;
  close(overlayId?: string): void;
}

export interface WidgetScheduleService {
  setInterval(id: string, callback: () => void, intervalMs: number): () => void;
}

export interface WidgetNotificationService {
  send(payload: NotificationPayload): Promise<void>;
}

export interface WidgetEventBus {
  emit<TPayload = unknown>(type: string, payload?: TPayload): void;
  subscribe<TPayload = unknown>(type: string, handler: (payload: TPayload) => void): () => void;
}

export interface WidgetLogger {
  debug(message: string, data?: unknown): void;
  info(message: string, data?: unknown): void;
  warn(message: string, data?: unknown): void;
  error(message: string, data?: unknown): void;
}

export interface WidgetWindowService {
  closeCurrent(): Promise<void> | void;
  positionCurrent(): Promise<{ x: number; y: number } | null>;
  resizeCurrent(size: { width: number; height: number }): Promise<void> | void;
  startDrag(): Promise<void> | void;
}

export interface WidgetRuntime {
  widgetId: string;
  host: WidgetHostInfo;
  storage: WidgetStorageArea;
  settings: WidgetStorageArea;
  overlay: WidgetOverlayService;
  schedule: WidgetScheduleService;
  notification: WidgetNotificationService;
  events: WidgetEventBus;
  logger: WidgetLogger;
  window: WidgetWindowService;
}

export interface WidgetModuleSurface extends WidgetSurfaceManifest {
  id: string;
}

export interface WidgetModuleHostWidget {
  id: string;
  name: string;
  version: string;
  manifest: WidgetManifest;
}

export interface WidgetModuleMountContext {
  baseUrl: string;
  container: HTMLElement;
  contribution?: WidgetContributionDescriptor;
  route?: WidgetRoute;
  runtime: WidgetRuntime;
  surface: WidgetModuleSurface;
  widget: WidgetModuleHostWidget;
}

export type WidgetModuleCleanup = void | (() => void);

export type WidgetModuleMount = (context: WidgetModuleMountContext) => WidgetModuleCleanup;

export type OverlayRoute =
  | { kind: "control" }
  | { kind: "widget"; segments: string[]; params: URLSearchParams };

export interface WidgetRoute {
  widgetId: string;
  surface: string;
  segments: string[];
  params: URLSearchParams;
  overlayId?: string;
}

export interface WidgetActivationContext {
  runtime: WidgetRuntime;
  host: WidgetHostInfo;
}

export interface WidgetContribution {
  slot: string;
  id?: string;
}

export interface WidgetModule<TContribution extends WidgetContribution = WidgetContribution> {
  manifest: WidgetManifest;
  record?: WidgetInstallRecord;
  activate(context: WidgetActivationContext): TContribution[];
}

export function defineWidgetModule<TContribution extends WidgetContribution>(
  module: WidgetModule<TContribution>
): WidgetModule<TContribution> {
  if (module.record && module.record.manifest.id !== module.manifest.id) {
    throw new Error(
      `Widget record id "${module.record.manifest.id}" does not match manifest id "${module.manifest.id}".`
    );
  }

  return module;
}

export function createWidgetOverlayRoute(widgetId: string, surface: string, ...parts: string[]) {
  const segments = ["overlay", "widget", widgetId, surface, ...parts].map(encodeURIComponent);
  return `/${segments.join("/")}`;
}

export function parseWidgetOverlayRoute(route: OverlayRoute): WidgetRoute | null {
  if (route.kind !== "widget") return null;

  const segments = route.segments.map(decodeRouteSegment);
  if (segments[0] !== "widget" || !segments[1] || !segments[2]) return null;

  return {
    widgetId: segments[1],
    surface: segments[2],
    segments: segments.slice(3),
    params: route.params
  };
}

export function getWidgetOverlaySegments(
  route: OverlayRoute,
  widgetId: string,
  surface: string
): string[] | null {
  const parsed = parseWidgetOverlayRoute(route);
  if (!parsed || parsed.widgetId !== widgetId || parsed.surface !== surface) return null;
  return parsed.segments;
}

declare global {
  interface Window {
    __WIDGET_HOST__?: WidgetHostBridge;
  }
}

export function createWidgetClient(options: WidgetClientOptions): WidgetHostClient {
  const bridge = options.bridge ?? globalThis.window?.__WIDGET_HOST__;
  if (!bridge) {
    throw new Error("Widget host bridge is not available");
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
    },
    window: {
      closeCurrent: () => call("window", "closeCurrent", {}),
      positionCurrent: () => call("window", "positionCurrent", {}),
      resizeCurrent: (size) => call("window", "resizeCurrent", size),
      startDrag: () => call("window", "startDrag", {})
    }
  };
}

function decodeRouteSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
