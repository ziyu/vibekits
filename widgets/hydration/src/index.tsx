import type { ReactNode } from "react";
import { useEffect } from "react";
import { Coffee, Droplets, X } from "lucide-react";
import type { WidgetManifest } from "@working-kit/shared";
import {
  staticReactWidgetModule,
  useWidgetStorage,
  type WidgetComponentProps,
  type WidgetOverlayComponentProps
} from "@working-kit/widget-react";

export const HYDRATION_WIDGET_ID = "com.workingkit.hydration";

const STATE_KEY = "reminder-state";

export interface HydrationReminderState {
  enabled: boolean;
  intervalMinutes: number;
  lastTriggeredAt?: string;
  tone: "gentle" | "direct";
}

export const hydrationManifest: WidgetManifest = {
  id: HYDRATION_WIDGET_ID,
  name: "喝水提醒",
  version: "1.0.0",
  description: "在左下角轻轻提醒你喝一口水。",
  author: "Working Kit",
  entry: "hydration.html",
  icon: "droplets",
  permissions: ["overlay", "schedule", "storage", "notification", "settings"],
  defaultWindow: {
    kind: "overlay",
    width: 320,
    height: 132,
    position: "bottom-left",
    transparent: true,
    clickThrough: false
  },
  settingsSchema: {
    intervalMinutes: { type: "number", default: 50 },
    tone: { type: "string", default: "gentle" }
  }
};

export const defaultHydration: HydrationReminderState = {
  enabled: true,
  intervalMinutes: 50,
  lastTriggeredAt: new Date().toISOString(),
  tone: "gentle"
};

export const hydrationDefaultSettings = {
  intervalMinutes: 50,
  tone: "gentle"
};

export const hydrationWidget = staticReactWidgetModule({
  manifest: hydrationManifest,
  contributions: [
    {
      slot: "background",
      component: HydrationBackground
    },
    {
      slot: "dashboard.card",
      component: HydrationDashboardCard
    },
    {
      slot: "settings.section",
      component: HydrationSettingsSection
    },
    {
      slot: "overlay.route",
      surface: "toast",
      component: HydrationToastOverlay
    }
  ]
});

function HydrationBackground({ runtime }: WidgetComponentProps) {
  const [state, setState] = useHydrationState(runtime);

  useEffect(() => {
    return runtime.schedule.setInterval("hydration-reminder", () => {
      if (runtime.host.globalSettings.quietMode === true) return;
      if (!shouldTriggerReminder(state)) return;

      void openHydrationToast(runtime);
      void runtime.notification.send({
        title: "Working Kit",
        body: "喝一口水，给脑子加点缓冲区。"
      });
      setState((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
    }, 30_000);
  }, [runtime, setState, state]);

  return null;
}

function HydrationDashboardCard({ runtime }: WidgetComponentProps) {
  const [state, setState] = useHydrationState(runtime);

  return (
    <section className="metric-card accent-water">
      <div className="metric-icon">
        <Droplets size={22} />
      </div>
      <span>喝水提醒</span>
      <strong>{nextReminderCopy(minutesUntilNextReminder(state))}</strong>
      <button
        className="ghost-button"
        onClick={() => {
          void openHydrationToast(runtime);
          setState((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
        }}
      >
        <Coffee size={16} />
        喝过了
      </button>
    </section>
  );
}

function HydrationSettingsSection({ runtime }: WidgetComponentProps) {
  const [state, setState] = useHydrationState(runtime);

  return (
    <section className="settings-panel">
      <h2><Droplets size={18} /> 喝水提醒</h2>
      <RangeRow
        label="喝水间隔"
        value={state.intervalMinutes}
        min={20}
        max={120}
        suffix="分钟"
        onChange={(value) => setState((current) => ({ ...current, intervalMinutes: value }))}
      />
      <ToggleRow
        checked={state.enabled}
        icon={<Droplets size={17} />}
        label="启用喝水提醒"
        onChange={(checked) => setState((current) => ({ ...current, enabled: checked }))}
      />
    </section>
  );
}

function HydrationToastOverlay({ route, runtime }: WidgetOverlayComponentProps) {
  const close = () => {
    if (route.overlayId) {
      runtime.overlay.close(route.overlayId);
    } else {
      void runtime.window.closeCurrent();
    }
  };

  return (
    <main className="desktop-overlay desktop-reminder-overlay">
      <aside className="reminder-toast desktop-reminder-card hydration-toast">
        <div className="reminder-icon"><Droplets size={24} /></div>
        <div>
          <strong>喝一口水</strong>
          <span>给脑子和杯子都续一下。</span>
        </div>
        <button className="icon-button" onClick={close} title="关闭">
          <X size={16} />
        </button>
      </aside>
    </main>
  );
}

function useHydrationState(runtime: WidgetComponentProps["runtime"]) {
  return useWidgetStorage(runtime, STATE_KEY, defaultHydration);
}

function openHydrationToast(runtime: WidgetComponentProps["runtime"]) {
  const bounds = getScreenBounds();
  const width = 380;
  const height = 124;
  const margin = 24;

  return runtime.overlay.open("toast", {
    label: "hydration-toast",
    window: {
      width,
      height,
      x: bounds.left + margin,
      y: bounds.top + bounds.height - height - margin,
      clickThrough: false,
      transparent: true,
      focused: false
    }
  });
}

function minutesUntilNextReminder(config: HydrationReminderState, now = new Date()): number {
  if (!config.enabled) return Number.POSITIVE_INFINITY;
  if (!config.lastTriggeredAt) return 0;

  const last = new Date(config.lastTriggeredAt).getTime();
  if (Number.isNaN(last)) return 0;

  const elapsed = (now.getTime() - last) / 60_000;
  return Math.max(0, Math.ceil(config.intervalMinutes - elapsed));
}

function shouldTriggerReminder(config: HydrationReminderState, now = new Date()): boolean {
  return minutesUntilNextReminder(config, now) === 0;
}

function nextReminderCopy(minutes: number): string {
  if (minutes === Number.POSITIVE_INFINITY) return "已暂停";
  if (minutes <= 0) return "现在就喝一口";
  return `${minutes} 分钟后`;
}

function ToggleRow({
  checked,
  icon,
  label,
  onChange
}: {
  checked: boolean;
  icon: ReactNode;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <span>{icon}</span>
      <strong>{label}</strong>
      <button
        className={checked ? "toggle-on" : "toggle-off"}
        onClick={() => onChange(!checked)}
        type="button"
      >
        {checked ? "开启" : "关闭"}
      </button>
    </label>
  );
}

function RangeRow({
  label,
  max,
  min,
  onChange,
  suffix,
  value
}: {
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  suffix: string;
  value: number;
}) {
  return (
    <label className="field-row range-row">
      <span>{label}</span>
      <input
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.target.value))}
        type="range"
        value={value}
      />
      <strong>{value} {suffix}</strong>
    </label>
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
