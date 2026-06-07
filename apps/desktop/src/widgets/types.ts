import type { ReactNode } from "react";
import type {
  WidgetContributionDescriptor,
  WidgetContributionSlot,
  WidgetInstallRecord,
  WidgetManifest,
  WidgetSurfaceRenderer,
  WidgetSurfaceManifest
} from "@working-kit/shared";
import type { WidgetRuntime } from "@working-kit/widget-sdk";

export interface ResolvedWidgetSurface extends WidgetSurfaceManifest {
  id: string;
  renderer: WidgetSurfaceRenderer;
  readEntry?: () => Promise<{ html: string; baseUrl: string } | null>;
}

export interface ResolvedWidgetContribution extends WidgetContributionDescriptor {
  iconNode?: ReactNode;
  surface: string;
  surfaceRenderer: WidgetSurfaceRenderer;
}

export interface ResolvedWidget {
  record: WidgetInstallRecord;
  manifest: WidgetManifest;
  contributions: ResolvedWidgetContribution[];
  surfaces: Record<string, ResolvedWidgetSurface>;
}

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

export type RenderableSlot = Exclude<WidgetContributionSlot, "widget.action">;
