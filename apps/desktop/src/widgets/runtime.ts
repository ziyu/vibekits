import {
  createWidgetOverlayRoute,
  type WidgetEventBus,
  type WidgetHostInfo,
  type WidgetOverlayInstance,
  type WidgetOverlayOpenOptions,
  type WidgetRuntime,
  type WidgetStorageArea
} from "@vibekits/widget-sdk";
import { closeCurrentWindow, getCurrentWindowPosition, resizeCurrentWindow, startDesktopWindowDrag } from "../overlays/windowControls";
import { showNativeOverlay, notify } from "../lib/native";

export interface DesktopWidgetRuntimeOptions {
  widgetId: string;
  host: WidgetHostInfo;
  onWebOverlay?: (overlay: WidgetOverlayInstance) => void;
  onCloseWebOverlay?: (overlayId: string) => void;
}

const eventTargets = new Map<string, EventTarget>();

export function createDesktopWidgetRuntime({
  host,
  onCloseWebOverlay,
  onWebOverlay,
  widgetId
}: DesktopWidgetRuntimeOptions): WidgetRuntime {
  const events = createEventBus(widgetId);

  return {
    widgetId,
    host,
    storage: createStorageArea(widgetId, "storage"),
    settings: createStorageArea(widgetId, "settings"),
    events,
    overlay: {
      open: async (surface, options = {}) => {
        const overlayId = options.label ?? `${widgetId}:${surface}:${crypto.randomUUID()}`;
        const segments = options.segments ?? [];
        const params = toSearchParams(options.params);
        const route = `${createWidgetOverlayRoute(widgetId, surface, ...segments)}${params.size > 0 ? `?${params}` : ""}`;

        if (host.nativeAvailable && options.window) {
          await showNativeOverlay(
            widgetId,
            route,
            options.window.width,
            options.window.height,
            {
              label: overlayId,
              x: options.window.x,
              y: options.window.y,
              clickThrough: options.window.clickThrough,
              transparent: options.window.transparent,
              decorations: options.window.decorations,
              resizable: options.window.resizable,
              focused: options.window.focused
            }
          );
          return overlayId;
        }

        onWebOverlay?.({
          overlayId,
          widgetId,
          surface,
          segments,
          params
        });
        return overlayId;
      },
      close: (overlayId) => {
        if (overlayId) onCloseWebOverlay?.(overlayId);
      }
    },
    schedule: {
      setInterval: (_id, callback, intervalMs) => {
        const timer = window.setInterval(callback, intervalMs);
        return () => window.clearInterval(timer);
      }
    },
    notification: {
      send: (payload) => notify(payload.title, payload.body)
    },
    logger: {
      debug: (message, data) => console.debug(`[${widgetId}] ${message}`, data),
      info: (message, data) => console.info(`[${widgetId}] ${message}`, data),
      warn: (message, data) => console.warn(`[${widgetId}] ${message}`, data),
      error: (message, data) => console.error(`[${widgetId}] ${message}`, data)
    },
    window: {
      closeCurrent: closeCurrentWindow,
      positionCurrent: getCurrentWindowPosition,
      resizeCurrent: resizeCurrentWindow,
      startDrag: startDesktopWindowDrag
    }
  };
}

function createStorageArea(widgetId: string, area: "settings" | "storage"): WidgetStorageArea {
  return {
    get: (key, fallback) => {
      try {
        const raw = localStorage.getItem(storageKey(widgetId, area, key));
        return raw ? (JSON.parse(raw) as typeof fallback) : fallback;
      } catch {
        return fallback;
      }
    },
    set: (key, value) => {
      localStorage.setItem(storageKey(widgetId, area, key), JSON.stringify(value));
    },
    delete: (key) => {
      localStorage.removeItem(storageKey(widgetId, area, key));
    }
  };
}

function createEventBus(widgetId: string): WidgetEventBus {
  const target = getEventTarget(widgetId);

  return {
    emit: (type, payload) => {
      target.dispatchEvent(new CustomEvent(type, { detail: payload }));
    },
    subscribe: (type, handler) => {
      const listener = (event: Event) => handler((event as CustomEvent).detail);
      target.addEventListener(type, listener);
      return () => target.removeEventListener(type, listener);
    }
  };
}

function getEventTarget(widgetId: string): EventTarget {
  const existing = eventTargets.get(widgetId);
  if (existing) return existing;

  const target = new EventTarget();
  eventTargets.set(widgetId, target);
  return target;
}

function storageKey(widgetId: string, area: "settings" | "storage", key: string) {
  return `vibekits.widget.${widgetId}.${area}.${key}`;
}

function toSearchParams(params: WidgetOverlayOpenOptions["params"]): URLSearchParams {
  const search = new URLSearchParams();
  if (!params) return search;

  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) search.set(key, String(value));
  }
  return search;
}
