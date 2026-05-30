export const WIDGET_PERMISSIONS = [
  "storage",
  "schedule",
  "overlay",
  "notification",
  "settings"
] as const;

export type WidgetPermission = (typeof WIDGET_PERMISSIONS)[number];

export type WidgetWindowPosition =
  | "center-flyover"
  | "bottom-left"
  | "bottom-right"
  | "freeform"
  | "hidden";

export interface WidgetWindowDefaults {
  kind: "overlay" | "panel" | "note";
  width: number;
  height: number;
  position: WidgetWindowPosition;
  transparent: boolean;
  clickThrough: boolean;
}

export interface WidgetManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  entry: string;
  icon: string;
  permissions: WidgetPermission[];
  defaultWindow: WidgetWindowDefaults;
  settingsSchema: Record<string, unknown>;
}

export interface WidgetInstallRecord {
  manifest: WidgetManifest;
  source: "built-in" | "local-folder" | "local-zip" | "demo";
  enabled: boolean;
  installedAt: string;
  builtIn: boolean;
}

export interface WidgetCallEnvelope<TPayload = unknown> {
  id: string;
  widgetId: string;
  capability: WidgetPermission;
  method: string;
  payload: TPayload;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

const ID_PATTERN = /^[a-z0-9][a-z0-9.-]{1,62}[a-z0-9]$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

export function isWidgetPermission(value: unknown): value is WidgetPermission {
  return typeof value === "string" && WIDGET_PERMISSIONS.includes(value as WidgetPermission);
}

export function validateWidgetManifest(value: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return { ok: false, errors: ["manifest must be an object"] };
  }

  requireString(value, "id", errors, (id) => {
    if (!ID_PATTERN.test(id)) errors.push("id must be lowercase dns-like text");
  });
  requireString(value, "name", errors);
  requireString(value, "version", errors, (version) => {
    if (!VERSION_PATTERN.test(version)) errors.push("version must be semver-like");
  });
  requireString(value, "description", errors);
  requireString(value, "author", errors);
  requireString(value, "entry", errors, (entry) => {
    if (entry.startsWith("/") || entry.includes("..")) {
      errors.push("entry must be a relative path inside the widget package");
    }
  });
  requireString(value, "icon", errors);

  if (!Array.isArray(value.permissions)) {
    errors.push("permissions must be an array");
  } else {
    const seen = new Set<string>();
    for (const permission of value.permissions) {
      if (!isWidgetPermission(permission)) {
        errors.push(`unsupported permission: ${String(permission)}`);
      } else if (seen.has(permission)) {
        errors.push(`duplicate permission: ${permission}`);
      }
      seen.add(String(permission));
    }
  }

  validateDefaultWindow(value.defaultWindow, errors);

  if (!isRecord(value.settingsSchema)) {
    errors.push("settingsSchema must be an object");
  }

  return { ok: errors.length === 0, errors };
}

export function assertWidgetManifest(value: unknown): WidgetManifest {
  const result = validateWidgetManifest(value);
  if (!result.ok) {
    throw new Error(result.errors.join("; "));
  }
  return value as WidgetManifest;
}

export function safeWidgetId(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9.-]/g, "-").replace(/^-+|-+$/g, "");
}

function validateDefaultWindow(value: unknown, errors: string[]) {
  if (!isRecord(value)) {
    errors.push("defaultWindow must be an object");
    return;
  }

  const validKinds = new Set(["overlay", "panel", "note"]);
  const validPositions = new Set([
    "center-flyover",
    "bottom-left",
    "bottom-right",
    "freeform",
    "hidden"
  ]);

  if (typeof value.kind !== "string" || !validKinds.has(value.kind)) {
    errors.push("defaultWindow.kind is invalid");
  }
  if (!isPositiveNumber(value.width)) errors.push("defaultWindow.width must be positive");
  if (!isPositiveNumber(value.height)) errors.push("defaultWindow.height must be positive");
  if (typeof value.position !== "string" || !validPositions.has(value.position)) {
    errors.push("defaultWindow.position is invalid");
  }
  if (typeof value.transparent !== "boolean") errors.push("defaultWindow.transparent must be boolean");
  if (typeof value.clickThrough !== "boolean") errors.push("defaultWindow.clickThrough must be boolean");
}

function requireString(
  record: Record<string, unknown>,
  key: string,
  errors: string[],
  refine?: (value: string) => void
) {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${key} must be a non-empty string`);
    return;
  }
  refine?.(value);
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
