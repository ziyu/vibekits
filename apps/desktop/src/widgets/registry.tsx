import type { ReactNode } from "react";
import type { WidgetInstallRecord } from "@working-kit/shared";
import { builtInWidgetModules, builtInWidgetRecords as bundledWidgetRecords } from "@working-kit/builtin-widgets";
import { parseWidgetOverlayRoute, type OverlayRoute, type WidgetOverlayInstance, type WidgetRuntime } from "@working-kit/widget-sdk";
import type {
  ReactWidgetComponentContribution,
  ReactWidgetContribution,
  ReactWidgetModule,
  ReactWidgetOverlayContribution,
  ReactWidgetTabContribution
} from "@working-kit/widget-react";

export const widgetModules: ReactWidgetModule[] = [...builtInWidgetModules];

export const builtInWidgetRecords: WidgetInstallRecord[] = bundledWidgetRecords;

export interface WidgetRenderContext {
  enabledWidgetIds: Set<string>;
  getRuntime(widgetId: string): WidgetRuntime;
}

export interface WidgetTabRender {
  id: string;
  label: string;
  icon?: ReactNode;
  render(): ReactNode;
}

export function renderWidgetOverlay(route: OverlayRoute, context: WidgetRenderContext): ReactNode | null {
  const widgetRoute = parseWidgetOverlayRoute(route);
  if (!widgetRoute) return null;

  return renderWidgetRoute(widgetRoute, context);
}

export function renderWidgetOverlayInstance(
  overlay: WidgetOverlayInstance,
  context: WidgetRenderContext
): ReactNode | null {
  return renderWidgetRoute(overlay, context);
}

export function getWidgetDashboardHeroes(context: WidgetRenderContext): ReactNode[] {
  return renderComponentSlot("dashboard.hero", context);
}

export function getWidgetDashboardCards(context: WidgetRenderContext): ReactNode[] {
  return renderComponentSlot("dashboard.card", context);
}

export function getWidgetSettingsSections(context: WidgetRenderContext): ReactNode[] {
  return renderComponentSlot("settings.section", context);
}

export function getWidgetBackgrounds(context: WidgetRenderContext): ReactNode[] {
  return renderComponentSlot("background", context);
}

export function getWidgetTabs(context: WidgetRenderContext): WidgetTabRender[] {
  return getEnabledContributions(context)
    .filter((item): item is EnabledContribution<ReactWidgetTabContribution> => item.contribution.slot === "nav.tab")
    .map(({ contribution, module }) => ({
      id: contribution.id,
      label: contribution.label,
      icon: contribution.icon,
      render: () => {
        const Component = contribution.component;
        return <Component runtime={context.getRuntime(module.manifest.id)} />;
      }
    }));
}

function renderWidgetRoute(
  route: WidgetOverlayInstance | NonNullable<ReturnType<typeof parseWidgetOverlayRoute>>,
  context: WidgetRenderContext
): ReactNode | null {
  if (!context.enabledWidgetIds.has(route.widgetId)) return null;

  const match = getEnabledContributions(context).find(
    (item): item is EnabledContribution<ReactWidgetOverlayContribution> =>
      item.module.manifest.id === route.widgetId &&
      item.contribution.slot === "overlay.route" &&
      item.contribution.surface === route.surface
  );
  if (!match) return null;

  const Component = match.contribution.component;
  return <Component runtime={context.getRuntime(route.widgetId)} route={route} />;
}

function renderComponentSlot(slot: ReactWidgetComponentContribution["slot"], context: WidgetRenderContext): ReactNode[] {
  return getEnabledContributions(context)
    .filter((item): item is EnabledContribution<ReactWidgetComponentContribution> => item.contribution.slot === slot)
    .map(({ contribution, module }) => {
      const Component = contribution.component;
      return <Component key={`${module.manifest.id}:${contribution.slot}:${contribution.id ?? "default"}`} runtime={context.getRuntime(module.manifest.id)} />;
    });
}

interface EnabledContribution<TContribution extends ReactWidgetContribution = ReactWidgetContribution> {
  contribution: TContribution;
  module: ReactWidgetModule;
}

function getEnabledContributions(context: WidgetRenderContext): EnabledContribution[] {
  return widgetModules
    .filter((module) => context.enabledWidgetIds.has(module.manifest.id))
    .flatMap((module) =>
      module.activate({ runtime: context.getRuntime(module.manifest.id), host: context.getRuntime(module.manifest.id).host })
        .map((contribution) => ({ contribution, module }))
    );
}
