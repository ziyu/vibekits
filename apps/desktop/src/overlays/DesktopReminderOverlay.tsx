import { Droplets, Timer, X } from "lucide-react";
import type { ReminderKind } from "../types";
import { closeCurrentWindow } from "./windowControls";

export function DesktopReminderOverlay({ kind }: { kind: ReminderKind }) {
  const hydration = kind === "hydration";

  return (
    <main className="desktop-overlay desktop-reminder-overlay">
      <aside className={`reminder-toast desktop-reminder-card ${hydration ? "hydration-toast" : "standup-toast"}`}>
        <div className="reminder-icon">{hydration ? <Droplets size={24} /> : <Timer size={24} />}</div>
        <div>
          <strong>{hydration ? "喝一口水" : "站起来动动"}</strong>
          <span>{hydration ? "给脑子和杯子都续一下。" : "两分钟就好，别让肩颈加班。"}</span>
        </div>
        <button className="icon-button" onClick={() => void closeCurrentWindow()} title="关闭">
          <X size={16} />
        </button>
      </aside>
    </main>
  );
}
