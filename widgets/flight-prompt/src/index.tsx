import { useEffect } from "react";
import { Plane } from "lucide-react";
import type { WidgetManifest } from "@working-kit/shared";
import {
  staticReactWidgetModule,
  type WidgetComponentProps,
  type WidgetOverlayComponentProps
} from "@working-kit/widget-react";

export const FLIGHT_PROMPT_WIDGET_ID = "com.workingkit.flight-prompt";

const DEFAULT_MESSAGE = "先别急，保存一下手头工作";

export interface FlightPromptSettings {
  message: string;
  speed: number;
  intervalMinutes: number;
}

export const flightPromptManifest: WidgetManifest = {
  id: FLIGHT_PROMPT_WIDGET_ID,
  name: "飞机提示",
  version: "1.0.0",
  description: "让一句轻松的提醒从屏幕中间飞过去。",
  author: "Working Kit",
  entry: "flight.html",
  icon: "plane",
  permissions: ["overlay", "schedule", "settings", "notification"],
  defaultWindow: {
    kind: "overlay",
    width: 760,
    height: 180,
    position: "center-flyover",
    transparent: true,
    clickThrough: true
  },
  settingsSchema: {
    message: { type: "string", default: DEFAULT_MESSAGE },
    speed: { type: "number", default: 12 },
    intervalMinutes: { type: "number", default: 45 }
  }
};

export const flightPromptDefaultSettings: FlightPromptSettings = {
  message: DEFAULT_MESSAGE,
  speed: 12,
  intervalMinutes: 45
};

export const flightPromptWidget = staticReactWidgetModule({
  manifest: flightPromptManifest,
  contributions: [
    {
      slot: "dashboard.hero",
      component: FlightPromptDashboardHero
    },
    {
      slot: "overlay.route",
      surface: "flyover",
      component: FlightPromptOverlay
    }
  ]
});

function FlightPromptDashboardHero({ runtime }: WidgetComponentProps) {
  const startFlyover = () => {
    const bounds = getScreenBounds();
    const width = Math.max(bounds.width, 900);
    const height = 180;

    void runtime.overlay.open("flyover", {
      label: `flight-${Date.now()}`,
      params: { message: DEFAULT_MESSAGE },
      window: {
        width,
        height,
        x: bounds.left,
        y: bounds.top + Math.max(80, Math.round((bounds.height - height) * 0.44)),
        clickThrough: true,
        transparent: true,
        focused: false
      }
    });
  };

  return (
    <div className="widget-dashboard-hero">
      <button className="primary-action" onClick={startFlyover}>
        <Plane size={18} />
        飞一次
      </button>
      <div className="flight-strip">
        <div className="flight-track">
          <div className="mini-plane">
            <Plane size={32} />
          </div>
          <div className="message-ribbon">{DEFAULT_MESSAGE}</div>
        </div>
      </div>
    </div>
  );
}

function FlightPromptOverlay({ route, runtime }: WidgetOverlayComponentProps) {
  const close = () => {
    if (route.overlayId) {
      runtime.overlay.close(route.overlayId);
    } else {
      void runtime.window.closeCurrent();
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(close, 8_400);
    return () => window.clearTimeout(timer);
  });

  return (
    <main className="desktop-overlay desktop-flight-overlay" aria-live="polite">
      <div className="desktop-flight" onAnimationEnd={close}>
        <div className="desktop-flight-plane">
          <Plane size={48} />
        </div>
        <div className="desktop-flight-banner">{route.params.get("message") ?? DEFAULT_MESSAGE}</div>
      </div>
    </main>
  );
}

function getScreenBounds() {
  const screenWithOffsets = window.screen as Screen & { availLeft?: number; availTop?: number };

  return {
    left: screenWithOffsets.availLeft ?? 0,
    top: screenWithOffsets.availTop ?? 0,
    width: window.screen.availWidth || window.innerWidth,
    height: window.screen.availHeight || window.innerHeight
  };
}
