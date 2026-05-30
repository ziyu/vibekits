import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import {
  defineWidgetModule,
  type WidgetActivationContext,
  type WidgetContribution,
  type WidgetModule,
  type WidgetRoute,
  type WidgetRuntime
} from "@working-kit/widget-sdk";

export type ReactWidgetSlot =
  | "background"
  | "dashboard.hero"
  | "dashboard.card"
  | "settings.section"
  | "nav.tab"
  | "overlay.route";

export interface WidgetComponentProps {
  runtime: WidgetRuntime;
}

export interface WidgetOverlayComponentProps extends WidgetComponentProps {
  route: WidgetRoute;
}

export interface ReactWidgetContributionBase extends WidgetContribution {
  slot: ReactWidgetSlot;
}

export interface ReactWidgetComponentContribution extends ReactWidgetContributionBase {
  slot: Exclude<ReactWidgetSlot, "nav.tab" | "overlay.route">;
  component: ComponentType<WidgetComponentProps>;
}

export interface ReactWidgetTabContribution extends ReactWidgetContributionBase {
  slot: "nav.tab";
  id: string;
  label: string;
  icon?: ReactNode;
  component: ComponentType<WidgetComponentProps>;
}

export interface ReactWidgetOverlayContribution extends ReactWidgetContributionBase {
  slot: "overlay.route";
  surface: string;
  component: ComponentType<WidgetOverlayComponentProps>;
}

export type ReactWidgetContribution =
  | ReactWidgetComponentContribution
  | ReactWidgetTabContribution
  | ReactWidgetOverlayContribution;

export type ReactWidgetModule = WidgetModule<ReactWidgetContribution>;

export function defineReactWidgetModule(module: ReactWidgetModule): ReactWidgetModule {
  return defineWidgetModule(module);
}

export function staticReactWidgetModule(
  module: Omit<ReactWidgetModule, "activate"> & { contributions: ReactWidgetContribution[] }
): ReactWidgetModule {
  return defineReactWidgetModule({
    manifest: module.manifest,
    record: module.record,
    activate: () => module.contributions
  });
}

export function useWidgetStorage<TValue>(
  runtime: WidgetRuntime,
  key: string,
  fallback: TValue
): [TValue, (next: TValue | ((current: TValue) => TValue)) => void] {
  const eventName = useMemo(() => `storage:${key}`, [key]);
  const [value, setValue] = useState(() => runtime.storage.get(key, fallback));

  useEffect(() => {
    setValue(runtime.storage.get(key, fallback));
    return runtime.events.subscribe<TValue>(eventName, (next) => setValue(next));
  }, [eventName, fallback, key, runtime]);

  const update = (next: TValue | ((current: TValue) => TValue)) => {
    setValue((current) => {
      const resolved = typeof next === "function"
        ? (next as (current: TValue) => TValue)(current)
        : next;
      runtime.storage.set(key, resolved);
      runtime.events.emit(eventName, resolved);
      return resolved;
    });
  };

  return [value, update];
}
