import type { WidgetInstallRecord, WidgetSurfaceManifest } from "@working-kit/shared";
import { readNativeWidgetEntry } from "../../lib/native";
import { getRegisteredWidgetModule, resolveRegisteredModuleWidget } from "./bundled";
import type { ResolvedWidget, ResolvedWidgetContribution, ResolvedWidgetSurface, WidgetRenderContext } from "../types";

export function resolveInstalledWidgets(records: WidgetInstallRecord[], context: WidgetRenderContext): ResolvedWidget[] {
  return records
    .filter((record) => !record.builtIn)
    .map((record) => {
      if (getRegisteredWidgetModule(record.manifest.id)) {
        return resolveRegisteredModuleWidget(record, context);
      }
      return {
        record,
        manifest: record.manifest,
        surfaces: toInstalledSurfaces(record),
        contributions: toInstalledContributions(record)
      };
    });
}

function toInstalledSurfaces(record: WidgetInstallRecord): Record<string, ResolvedWidgetSurface> {
  const surfaces: Record<string, ResolvedWidgetSurface> = {};
  const declared = record.manifest.surfaces ?? {};

  for (const [id, surface] of Object.entries(declared)) {
    surfaces[id] = toInstalledSurface(record.manifest.id, id, surface);
  }

  surfaces.main ??= toInstalledSurface(record.manifest.id, "main", {
    entry: record.manifest.entry,
    window: record.manifest.defaultWindow
  });

  surfaces.entry ??= surfaces.main;

  for (const contribution of record.manifest.contributions ?? []) {
    surfaces[contribution.surface] ??= surfaces.main;
  }

  return surfaces;
}

function toInstalledSurface(widgetId: string, id: string, surface: WidgetSurfaceManifest): ResolvedWidgetSurface {
  const renderer = surface.renderer ?? "iframe";
  return {
    ...surface,
    id,
    renderer,
    readEntry: renderer === "iframe" || renderer === "module" ? () => readNativeWidgetEntry(widgetId, id) : undefined
  };
}

function toInstalledContributions(record: WidgetInstallRecord): ResolvedWidgetContribution[] {
  return (record.manifest.contributions ?? []).map((contribution) => ({
    ...contribution,
    surfaceRenderer: record.manifest.surfaces?.[contribution.surface]?.renderer ?? "iframe"
  }));
}
