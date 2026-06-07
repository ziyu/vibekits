import type { WidgetContributionSlot, WidgetInstallRecord } from "@working-kit/shared";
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
  return resolveInstalledWidgets(records, context);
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
