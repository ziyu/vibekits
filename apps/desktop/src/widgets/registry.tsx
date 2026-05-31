import type { WidgetContributionSlot, WidgetInstallRecord } from "@working-kit/shared";
import { builtInWidgetRecords, resolveBundledWidgets } from "./sources/bundled";
import { resolveInstalledWidgets } from "./sources/installed";
import {
  getWidgetTabs,
  openWidgetSurface,
  renderSlot,
  renderWidgetOverlayInstance,
  renderWidgetOverlayRoute,
  WidgetSurface
} from "./renderer";
import type { RenderableSlot, ResolvedWidget, ResolvedWidgetContribution, WidgetRenderContext } from "./types";

export { builtInWidgetRecords };
export {
  getWidgetTabs,
  openWidgetSurface,
  renderSlot,
  renderWidgetOverlayInstance,
  renderWidgetOverlayRoute,
  WidgetSurface
};
export type { ResolvedWidget, ResolvedWidgetContribution, WidgetRenderContext };

export function resolveWidgets(records: WidgetInstallRecord[], context: WidgetRenderContext): ResolvedWidget[] {
  return [
    ...resolveBundledWidgets(records, context),
    ...resolveInstalledWidgets(records, context)
  ];
}

export function getWidgetContributions(
  widget: ResolvedWidget,
  slot?: WidgetContributionSlot
): ResolvedWidgetContribution[] {
  return slot ? widget.contributions.filter((contribution) => contribution.slot === slot) : widget.contributions;
}

export function getRenderableContributions(
  widgets: ResolvedWidget[],
  slot: RenderableSlot
): ResolvedWidgetContribution[] {
  return widgets.flatMap((widget) => widget.contributions.filter((contribution) => contribution.slot === slot));
}
