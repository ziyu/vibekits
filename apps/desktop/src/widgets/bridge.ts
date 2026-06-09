import type { WidgetCallEnvelope, WidgetInstallRecord, WidgetPermission } from "@vibekits/shared";
import type { WidgetRuntime } from "@vibekits/widget-sdk";
import type { WidgetEntryDocument } from "../lib/native";

export interface WidgetBridgeRequest {
  type: "widget-host:invoke";
  requestId: string;
  envelope: WidgetCallEnvelope<Record<string, unknown>>;
}

interface WidgetBridgeResponse {
  type: "widget-host:invoke-result";
  requestId: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

export async function handleWidgetBridgeCall(
  widget: WidgetInstallRecord,
  runtime: WidgetRuntime,
  envelope: WidgetCallEnvelope<Record<string, unknown>>,
  onClose?: () => void
): Promise<unknown> {
  const capability = envelope.capability;
  if (!isDeclaredPermission(widget, capability)) {
    throw new Error(`widget did not request '${capability}' permission`);
  }

  const payload = isRecord(envelope.payload) ? envelope.payload : {};

  switch (capability) {
    case "storage":
      return handleStorageCall(runtime, envelope.method, payload);
    case "settings":
      return handleSettingsCall(runtime, envelope.method, payload);
    case "schedule":
      return handleScheduleCall(runtime, envelope.method, payload);
    case "notification":
      return handleNotificationCall(runtime, envelope.method, payload);
    case "overlay":
      return handleOverlayCall(runtime, envelope.method, payload, onClose);
    case "window":
      return handleWindowCall(runtime, envelope.method, payload);
    default:
      throw new Error(`unsupported capability: ${String(capability)}`);
  }
}

export function createPermissionedWidgetRuntime(widget: WidgetInstallRecord, runtime: WidgetRuntime): WidgetRuntime {
  const authorize = (capability: WidgetPermission) => {
    if (!isDeclaredPermission(widget, capability)) {
      throw new Error(`widget did not request '${capability}' permission`);
    }
  };

  return {
    ...runtime,
    storage: {
      get: (key, fallback) => {
        authorize("storage");
        return runtime.storage.get(key, fallback);
      },
      set: (key, value) => {
        authorize("storage");
        runtime.storage.set(key, value);
      },
      delete: (key) => {
        authorize("storage");
        runtime.storage.delete(key);
      }
    },
    settings: {
      get: (key, fallback) => {
        authorize("settings");
        return runtime.settings.get(key, fallback);
      },
      set: (key, value) => {
        authorize("settings");
        runtime.settings.set(key, value);
      },
      delete: (key) => {
        authorize("settings");
        runtime.settings.delete(key);
      }
    },
    overlay: {
      open: (surface, options) => {
        authorize("overlay");
        return runtime.overlay.open(surface, options);
      },
      close: (overlayId) => {
        authorize("overlay");
        runtime.overlay.close(overlayId);
      }
    },
    schedule: {
      setInterval: (id, callback, intervalMs) => {
        authorize("schedule");
        return runtime.schedule.setInterval(id, callback, intervalMs);
      }
    },
    notification: {
      send: (payload) => {
        authorize("notification");
        return runtime.notification.send(payload);
      }
    },
    window: {
      closeCurrent: () => {
        authorize("window");
        return runtime.window.closeCurrent();
      },
      positionCurrent: () => {
        authorize("window");
        return runtime.window.positionCurrent();
      },
      resizeCurrent: (size) => {
        authorize("window");
        return runtime.window.resizeCurrent(size);
      },
      startDrag: () => {
        authorize("window");
        return runtime.window.startDrag();
      }
    }
  };
}

export function injectWidgetHostBridge(entry: WidgetEntryDocument, widgetId: string) {
  const bridgeScript = `<script>
(() => {
  const widgetId = ${JSON.stringify(widgetId)};
  const pending = new Map();
  const nextId = () => {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
    return String(Date.now()) + "-" + Math.random().toString(16).slice(2);
  };
  window.__WIDGET_HOST__ = {
    invoke(envelope) {
      const requestId = nextId();
      const normalized = { ...envelope, widgetId };
      parent.postMessage({ type: "widget-host:invoke", requestId, envelope: normalized }, "*");
      return new Promise((resolve, reject) => pending.set(requestId, { resolve, reject }));
    }
  };
  window.addEventListener("message", (event) => {
    const message = event.data;
    if (!message || message.type !== "widget-host:invoke-result") return;
    const callbacks = pending.get(message.requestId);
    if (!callbacks) return;
    pending.delete(message.requestId);
    if (message.ok) callbacks.resolve(message.result);
    else callbacks.reject(new Error(message.error || "Widget host bridge call failed"));
  });
})();
</script>`;
  const headPayload = `<base href="${escapeAttribute(entry.baseUrl)}">${bridgeScript}`;

  if (/<head(\s[^>]*)?>/i.test(entry.html)) {
    return entry.html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}${headPayload}`);
  }
  return `${headPayload}${entry.html}`;
}

export function postBridgeResponse(target: Window | null | undefined, response: Omit<WidgetBridgeResponse, "type">) {
  target?.postMessage({ type: "widget-host:invoke-result", ...response }, "*");
}

export function isWidgetBridgeRequest(value: unknown): value is WidgetBridgeRequest {
  return (
    isRecord(value) &&
    value.type === "widget-host:invoke" &&
    typeof value.requestId === "string" &&
    isRecord(value.envelope)
  );
}

function handleStorageCall(runtime: WidgetRuntime, method: string, payload: Record<string, unknown>) {
  const key = readKey(payload);
  if (method === "get") return runtime.storage.get(key, null);
  if (method === "set") {
    runtime.storage.set(key, payload.value ?? null);
    return null;
  }
  if (method === "delete") {
    runtime.storage.delete(key);
    return null;
  }
  throw new Error(`unsupported storage method: ${method}`);
}

function handleSettingsCall(runtime: WidgetRuntime, method: string, payload: Record<string, unknown>) {
  const key = readKey(payload);
  if (method === "get") return runtime.settings.get(key, null);
  if (method === "set") {
    runtime.settings.set(key, payload.value ?? null);
    return null;
  }
  throw new Error(`unsupported settings method: ${method}`);
}

function handleScheduleCall(runtime: WidgetRuntime, method: string, payload: Record<string, unknown>) {
  const id = typeof payload.id === "string" && payload.id ? payload.id : "default";
  if (method === "create" || method === "update") {
    runtime.storage.set(`schedule:${id}`, { ...payload, updatedAt: new Date().toISOString() });
    return null;
  }
  if (method === "cancel") {
    runtime.storage.delete(`schedule:${id}`);
    return null;
  }
  throw new Error(`unsupported schedule method: ${method}`);
}

async function handleNotificationCall(runtime: WidgetRuntime, method: string, payload: Record<string, unknown>) {
  if (method !== "send") throw new Error(`unsupported notification method: ${method}`);
  await runtime.notification.send({
    body: typeof payload.body === "string" ? payload.body : "",
    title: typeof payload.title === "string" ? payload.title : "VibeKits"
  });
  return null;
}

async function handleOverlayCall(
  runtime: WidgetRuntime,
  method: string,
  payload: Record<string, unknown>,
  onClose?: () => void
) {
  if (method === "hide") {
    onClose?.();
    return null;
  }
  if (method === "show") {
    return runtime.overlay.open(
      typeof payload.route === "string" && payload.route ? payload.route : "main",
      {
        label: typeof payload.label === "string" ? payload.label : undefined,
        window: {
          clickThrough: typeof payload.clickThrough === "boolean" ? payload.clickThrough : false,
          height: typeof payload.height === "number" ? payload.height : 220,
          transparent: true,
          width: typeof payload.width === "number" ? payload.width : 380,
          x: typeof payload.x === "number" ? payload.x : undefined,
          y: typeof payload.y === "number" ? payload.y : undefined
        }
      }
    );
  }
  throw new Error(`unsupported overlay method: ${method}`);
}

async function handleWindowCall(
  runtime: WidgetRuntime,
  method: string,
  payload: Record<string, unknown>
) {
  if (method === "closeCurrent") {
    await runtime.window.closeCurrent();
    return null;
  }
  if (method === "positionCurrent") {
    return runtime.window.positionCurrent();
  }
  if (method === "resizeCurrent") {
    await runtime.window.resizeCurrent({
      width: readFiniteNumber(payload, "width"),
      height: readFiniteNumber(payload, "height")
    });
    return null;
  }
  if (method === "startDrag") {
    await runtime.window.startDrag();
    return null;
  }
  throw new Error(`unsupported window method: ${method}`);
}

function isDeclaredPermission(widget: WidgetInstallRecord, capability: unknown): capability is WidgetPermission {
  return typeof capability === "string" && widget.manifest.permissions.includes(capability as WidgetPermission);
}

function readKey(payload: Record<string, unknown>) {
  if (typeof payload.key === "string" && payload.key) return payload.key;
  throw new Error("payload.key is required");
}

function readFiniteNumber(payload: Record<string, unknown>, key: string) {
  const value = payload[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  throw new Error(`payload.${key} must be a finite number`);
}

function escapeAttribute(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
