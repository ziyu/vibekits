import {
  FLIGHT_PROMPT_WIDGET_ID,
  flightPromptDefaultSettings,
  flightPromptManifest,
  flightPromptWidget
} from "@working-kit/widget-flight-prompt";
import {
  HYDRATION_WIDGET_ID,
  defaultHydration,
  hydrationDefaultSettings,
  hydrationManifest,
  hydrationWidget
} from "@working-kit/widget-hydration";
import {
  STANDUP_WIDGET_ID,
  defaultStandup,
  standupDefaultSettings,
  standupManifest,
  standupWidget
} from "@working-kit/widget-standup";
import {
  STICKY_NOTES_WIDGET_ID,
  initialNotes,
  stickyNotesDefaultSettings,
  stickyNotesManifest,
  stickyNotesWidget
} from "@working-kit/widget-sticky-notes";
import type { WidgetInstallRecord, WidgetManifest } from "@working-kit/shared";
import type { ReactWidgetModule } from "@working-kit/widget-react";

export {
  FLIGHT_PROMPT_WIDGET_ID,
  HYDRATION_WIDGET_ID,
  STANDUP_WIDGET_ID,
  STICKY_NOTES_WIDGET_ID,
  defaultHydration,
  defaultStandup,
  flightPromptManifest,
  hydrationManifest,
  initialNotes,
  standupManifest,
  stickyNotesManifest
};

export const builtInWidgetModules = [
  flightPromptWidget,
  hydrationWidget,
  standupWidget,
  stickyNotesWidget
] satisfies ReactWidgetModule[];

export const builtInWidgetManifests = [
  flightPromptManifest,
  hydrationManifest,
  standupManifest,
  stickyNotesManifest
] as const satisfies readonly WidgetManifest[];

export const builtInWidgetRecords: WidgetInstallRecord[] = builtInWidgetManifests.map((manifest) => ({
  manifest,
  source: "built-in",
  enabled: true,
  installedAt: "built-in",
  builtIn: true
}));

export const builtInDefaultSettings: Record<string, Record<string, unknown>> = {
  [FLIGHT_PROMPT_WIDGET_ID]: { ...flightPromptDefaultSettings },
  [HYDRATION_WIDGET_ID]: { ...hydrationDefaultSettings },
  [STANDUP_WIDGET_ID]: { ...standupDefaultSettings },
  [STICKY_NOTES_WIDGET_ID]: { ...stickyNotesDefaultSettings }
};
