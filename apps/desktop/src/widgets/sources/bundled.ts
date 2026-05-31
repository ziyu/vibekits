import { builtInWidgetModules, builtInWidgetRecords as bundledWidgetRecords } from "@working-kit/builtin-widgets";
import type { WidgetContributionDescriptor, WidgetInstallRecord, WidgetManifest } from "@working-kit/shared";
import type {
  ReactWidgetComponentContribution,
  ReactWidgetContribution,
  ReactWidgetOverlayContribution,
  ReactWidgetTabContribution,
  ReactWidgetModule
} from "@working-kit/widget-react";
import type { ResolvedWidget, ResolvedWidgetContribution, ResolvedWidgetSurface, WidgetRenderContext } from "../types";

const modulesById = new Map<string, ReactWidgetModule>(builtInWidgetModules.map((module) => [module.manifest.id, module]));

export const builtInWidgetRecords: WidgetInstallRecord[] = bundledWidgetRecords;

export function registerWidgetModules(modules: ReactWidgetModule[]) {
  for (const module of modules) modulesById.set(module.manifest.id, module);
}

export function getRegisteredWidgetModule(widgetId: string): ReactWidgetModule | undefined {
  return modulesById.get(widgetId);
}

export function resolveBundledWidgets(records: WidgetInstallRecord[], context: WidgetRenderContext): ResolvedWidget[] {
  return records
    .filter((record) => record.builtIn)
    .map((record) => resolveRegisteredModuleWidget(record, context));
}

export function resolveRegisteredModuleWidget(record: WidgetInstallRecord, context: WidgetRenderContext): ResolvedWidget {
  const module = getRegisteredWidgetModule(record.manifest.id);
  const reactContributions = module
    ? module.activate({
        runtime: context.getRuntime(record.manifest.id),
        host: context.getRuntime(record.manifest.id).host
      }).map((contribution) => toReactContribution(record.manifest, contribution))
    : [];
  const manifestContributions = (record.manifest.contributions ?? []).map((contribution) =>
    toManifestContribution(record.manifest, contribution)
  );
  const contributions = [...reactContributions, ...manifestContributions];

  return {
    record,
    manifest: record.manifest,
    contributions,
    surfaces: toBundledSurfaces(record.manifest, reactContributions)
  };
}

function toReactContribution(
  manifest: WidgetManifest,
  contribution: ReactWidgetContribution
): ResolvedWidgetContribution {
  if (contribution.slot === "nav.tab") {
    const tab = contribution as ReactWidgetTabContribution;
    return {
      id: tab.id,
      label: tab.label,
      slot: tab.slot,
      surface: tab.id,
      surfaceRenderer: "react-module",
      icon: typeof manifest.icon === "string" ? manifest.icon : undefined,
      iconNode: tab.icon,
      react: {
        component: tab.component,
        overlay: false
      }
    };
  }

  if (contribution.slot === "overlay.route") {
    const overlay = contribution as ReactWidgetOverlayContribution;
    return {
      id: overlay.id ?? overlay.surface,
      label: overlay.id ?? overlay.surface,
      slot: overlay.slot,
      surface: overlay.surface,
      surfaceRenderer: "react-module",
      react: {
        component: overlay.component,
        overlay: true
      }
    };
  }

  const component = contribution as ReactWidgetComponentContribution;
  return {
    id: component.id ?? component.slot,
    label: component.id ?? component.slot,
    slot: component.slot,
    surface: component.id ?? component.slot,
    surfaceRenderer: "react-module",
    react: {
      component: component.component,
      overlay: false
    }
  };
}

function toManifestContribution(
  manifest: WidgetManifest,
  contribution: WidgetContributionDescriptor
): ResolvedWidgetContribution {
  const surface = manifest.surfaces?.[contribution.surface];
  return {
    ...contribution,
    surfaceRenderer: surface?.renderer ?? "iframe"
  };
}

function toBundledSurfaces(
  manifest: WidgetManifest,
  reactContributions: ResolvedWidgetContribution[]
): Record<string, ResolvedWidgetSurface> {
  const surfaces: Record<string, ResolvedWidgetSurface> = {};

  for (const [id, surface] of Object.entries(manifest.surfaces ?? {})) {
    const renderer = surface.renderer ?? "iframe";
    surfaces[id] = {
      ...surface,
      id,
      renderer,
      readEntry: renderer === "iframe" || renderer === "module" ? () => fetchBundledSurfaceEntry(surface.entry) : undefined
    };
  }

  for (const contribution of reactContributions) {
    surfaces[contribution.surface] = {
      id: contribution.surface,
      entry: manifest.entry,
      renderer: "react-module",
      window: manifest.surfaces?.[contribution.surface]?.window ?? manifest.defaultWindow
    };
  }

  surfaces.main ??= {
    id: "main",
    entry: manifest.entry,
    renderer: "react-module",
    window: manifest.defaultWindow
  };

  return surfaces;
}

async function fetchBundledSurfaceEntry(entry: string) {
  const response = await fetch(entry);
  if (!response.ok) {
    throw new Error(`failed to load bundled widget surface: ${entry}`);
  }
  const html = await response.text();
  const baseUrl = new URL(entry, window.location.href).toString().replace(/[^/]*$/, "");
  return { html, baseUrl };
}
