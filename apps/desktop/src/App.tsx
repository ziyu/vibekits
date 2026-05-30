import { ControlCenter } from "./app/ControlCenter";
import { useOverlayDocumentMode, useOverlayRoute } from "./hooks/useOverlayRoute";
import { DesktopFlightOverlay } from "./overlays/DesktopFlightOverlay";
import { DesktopNoteOverlay } from "./overlays/DesktopNoteOverlay";
import { DesktopReminderOverlay } from "./overlays/DesktopReminderOverlay";

export function App() {
  const route = useOverlayRoute();
  useOverlayDocumentMode(route.kind !== "control");

  if (route.kind === "flight") {
    return <DesktopFlightOverlay message={route.message} />;
  }
  if (route.kind === "reminder") {
    return <DesktopReminderOverlay kind={route.reminder} />;
  }
  if (route.kind === "note") {
    return <DesktopNoteOverlay noteId={route.noteId} />;
  }

  return <ControlCenter />;
}
