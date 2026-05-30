import { useEffect } from "react";
import { Plane } from "lucide-react";
import { closeCurrentWindow } from "./windowControls";

export function DesktopFlightOverlay({ message }: { message: string }) {
  useEffect(() => {
    const timer = window.setTimeout(() => void closeCurrentWindow(), 8_400);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="desktop-overlay desktop-flight-overlay" aria-live="polite">
      <div className="desktop-flight" onAnimationEnd={() => void closeCurrentWindow()}>
        <div className="desktop-flight-plane">
          <Plane size={48} />
        </div>
        <div className="desktop-flight-banner">{message}</div>
      </div>
    </main>
  );
}
