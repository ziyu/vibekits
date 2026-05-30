import { Droplets, Plane, Timer, X } from "lucide-react";
import type { FlyoverToast, ReminderKind } from "../types";

export function ReminderToast({ kind, onClose }: { kind: ReminderKind; onClose: () => void }) {
  const hydration = kind === "hydration";

  return (
    <aside className={`reminder-toast ${hydration ? "hydration-toast" : "standup-toast"}`}>
      <div className="reminder-icon">{hydration ? <Droplets size={24} /> : <Timer size={24} />}</div>
      <div>
        <strong>{hydration ? "喝一口水" : "站起来动动"}</strong>
        <span>{hydration ? "给脑子和杯子都续一下。" : "两分钟就好，别让肩颈加班。"}</span>
      </div>
      <button className="icon-button" onClick={onClose}>
        <X size={16} />
      </button>
    </aside>
  );
}

export function FlyoverLayer({ flyovers }: { flyovers: FlyoverToast[] }) {
  return (
    <div className="flyover-layer" aria-live="polite">
      {flyovers.map((flyover) => (
        <div className="flyover" key={flyover.id}>
          <div className="flyover-plane">
            <Plane size={42} />
          </div>
          <div className="flyover-banner">{flyover.message}</div>
        </div>
      ))}
    </div>
  );
}
