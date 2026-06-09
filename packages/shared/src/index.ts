export const WIDGET_PERMISSIONS = [
  "storage",
  "schedule",
  "overlay",
  "window",
  "notification",
  "settings"
] as const;

export type WidgetPermission = (typeof WIDGET_PERMISSIONS)[number];

export const WIDGET_CONTRIBUTION_SLOTS = [
  "background",
  "dashboard.hero",
  "dashboard.card",
  "overlay.route",
  "settings.section",
  "nav.tab",
  "widget.action"
] as const;

export type WidgetContributionSlot = (typeof WIDGET_CONTRIBUTION_SLOTS)[number];

export const WIDGET_SURFACE_RENDERERS = ["iframe", "module"] as const;

export type WidgetSurfaceRenderer = (typeof WIDGET_SURFACE_RENDERERS)[number];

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
  schemaVersion?: number;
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
  surfaces?: Record<string, WidgetSurfaceManifest>;
  contributions?: WidgetContributionDescriptor[];
}

export interface WidgetSurfaceManifest {
  entry: string;
  renderer?: WidgetSurfaceRenderer;
  window?: WidgetWindowDefaults;
}

export interface WidgetContributionDescriptor {
  id: string;
  slot: WidgetContributionSlot;
  label: string;
  surface: string;
  icon?: string;
}

export type WidgetContributionManifest = WidgetContributionDescriptor;

export type WidgetSourceKind = "local-folder" | "local-zip" | "preinstalled-zip";

export interface WidgetInstallRecord {
  manifest: WidgetManifest;
  source: WidgetSourceKind;
  enabled: boolean;
  installedAt: string;
  packageHash?: string;
  sourcePath?: string;
  preinstalled?: {
    bundleId: string;
    bundledVersion: string;
    resourcePath: string;
  };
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

export function isWidgetContributionSlot(value: unknown): value is WidgetContributionSlot {
  return typeof value === "string" && WIDGET_CONTRIBUTION_SLOTS.includes(value as WidgetContributionSlot);
}

export function isWidgetSurfaceRenderer(value: unknown): value is WidgetSurfaceRenderer {
  return typeof value === "string" && WIDGET_SURFACE_RENDERERS.includes(value as WidgetSurfaceRenderer);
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
  validateSurfaces(value.surfaces, errors);

  if (!isRecord(value.settingsSchema)) {
    errors.push("settingsSchema must be an object");
  }

  validateContributions(value.contributions, errors);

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

function validateContributions(value: unknown, errors: string[]) {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    errors.push("contributions must be an array");
    return;
  }

  const seen = new Set<string>();
  for (const item of value) {
    if (!isRecord(item)) {
      errors.push("contribution must be an object");
      continue;
    }

    requireString(item, "id", errors);
    requireString(item, "label", errors);
    requireString(item, "surface", errors, (surface) => {
      if (surface.startsWith("/") || surface.includes("..")) {
        errors.push("contribution surface must be a relative surface name");
      }
    });

    if (!isWidgetContributionSlot(item.slot)) {
      errors.push(`unsupported contribution slot: ${String(item.slot)}`);
    }

    const key = `${String(item.slot)}:${String(item.id)}`;
    if (seen.has(key)) errors.push(`duplicate contribution: ${key}`);
    seen.add(key);
  }
}

function validateSurfaces(value: unknown, errors: string[]) {
  if (value === undefined) return;
  if (!isRecord(value)) {
    errors.push("surfaces must be an object");
    return;
  }

  for (const [surfaceId, surface] of Object.entries(value)) {
    if (!/^[a-z0-9][a-z0-9.-]{0,62}[a-z0-9]$|^[a-z0-9]$/.test(surfaceId)) {
      errors.push(`surface id is invalid: ${surfaceId}`);
    }
    if (!isRecord(surface)) {
      errors.push(`surface must be an object: ${surfaceId}`);
      continue;
    }
    requireString(surface, "entry", errors, (entry) => {
      if (entry.startsWith("/") || entry.includes("..")) {
        errors.push("surface entry must be a relative path inside the widget package");
      }
    });
    if (surface.renderer !== undefined && !isWidgetSurfaceRenderer(surface.renderer)) {
      errors.push(`unsupported surface renderer: ${String(surface.renderer)}`);
    }
    if (surface.window !== undefined) validateDefaultWindow(surface.window, errors);
  }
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
