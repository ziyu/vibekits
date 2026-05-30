import type { ReactNode } from "react";
import { useEffect } from "react";
import { CheckCircle2, Timer, X } from "lucide-react";
import type { WidgetManifest } from "@working-kit/shared";
import {
  staticReactWidgetModule,
  useWidgetStorage,
  type WidgetComponentProps,
  type WidgetOverlayComponentProps
} from "@working-kit/widget-react";

export const STANDUP_WIDGET_ID = "com.workingkit.standup";

const STATE_KEY = "reminder-state";

export interface StandupReminderState {
  enabled: boolean;
  intervalMinutes: number;
  lastTriggeredAt?: string;
  snoozeMinutes: number;
}

export const standupManifest: WidgetManifest = {
  id: STANDUP_WIDGET_ID,
  name: "站立提醒",
  version: "1.0.0",
  description: "长时间工作后提醒你站起来活动一下。",
  author: "Working Kit",
  entry: "standup.html",
  icon: "person-standing",
  permissions: ["overlay", "schedule", "storage", "notification", "settings"],
  defaultWindow: {
    kind: "overlay",
    width: 360,
    height: 156,
    position: "bottom-right",
    transparent: true,
    clickThrough: false
  },
  settingsSchema: {
    intervalMinutes: { type: "number", default: 80 },
    snoozeMinutes: { type: "number", default: 10 }
  }
};

export const defaultStandup: StandupReminderState = {
  enabled: true,
  intervalMinutes: 80,
  lastTriggeredAt: new Date().toISOString(),
  snoozeMinutes: 10
};

export const standupDefaultSettings = {
  intervalMinutes: 80,
  snoozeMinutes: 10
};

export const standupWidget = staticReactWidgetModule({
  manifest: standupManifest,
  contributions: [
    {
      slot: "background",
      component: StandupBackground
    },
    {
      slot: "dashboard.card",
      component: StandupDashboardCard
    },
    {
      slot: "settings.section",
      component: StandupSettingsSection
    },
    {
      slot: "overlay.route",
      surface: "toast",
      component: StandupToastOverlay
    }
  ]
});

function StandupBackground({ runtime }: WidgetComponentProps) {
  const [state, setState] = useStandupState(runtime);

  useEffect(() => {
    return runtime.schedule.setInterval("standup-reminder", () => {
      if (runtime.host.globalSettings.quietMode === true) return;
      if (!shouldTriggerReminder(state)) return;

      void openStandupToast(runtime);
      void runtime.notification.send({
        title: "Working Kit",
        body: "站起来活动两分钟，肩颈会感谢你。"
      });
      setState((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
    }, 30_000);
  }, [runtime, setState, state]);

  return null;
}

function StandupDashboardCard({ runtime }: WidgetComponentProps) {
  const [state, setState] = useStandupState(runtime);

  return (
    <section className="metric-card accent-stand">
      <div className="metric-icon">
        <Timer size={22} />
      </div>
      <span>站立提醒</span>
      <strong>{nextReminderCopy(minutesUntilNextReminder(state))}</strong>
      <button
        className="ghost-button"
        onClick={() => {
          void openStandupToast(runtime);
          setState((current) => ({ ...current, lastTriggeredAt: new Date().toISOString() }));
        }}
      >
        <CheckCircle2 size={16} />
        活动一下
      </button>
    </section>
  );
}

function StandupSettingsSection({ runtime }: WidgetComponentProps) {
  const [state, setState] = useStandupState(runtime);

  return (
    <section className="settings-panel">
      <h2><Timer size={18} /> 站立提醒</h2>
      <RangeRow
        label="站立间隔"
        value={state.intervalMinutes}
        min={30}
        max={150}
        suffix="分钟"
        onChange={(value) => setState((current) => ({ ...current, intervalMinutes: value }))}
      />
      <ToggleRow
        checked={state.enabled}
        icon={<Timer size={17} />}
        label="启用站立提醒"
        onChange={(checked) => setState((current) => ({ ...current, enabled: checked }))}
      />
    </section>
  );
}

function StandupToastOverlay({ route, runtime }: WidgetOverlayComponentProps) {
  const close = () => {
    if (route.overlayId) {
      runtime.overlay.close(route.overlayId);
    } else {
      void runtime.window.closeCurrent();
    }
  };

  return (
    <main className="desktop-overlay desktop-reminder-overlay">
      <aside className="reminder-toast desktop-reminder-card standup-toast">
        <div className="reminder-icon"><Timer size={24} /></div>
        <div>
          <strong>站起来动动</strong>
          <span>两分钟就好，别让肩颈加班。</span>
        </div>
        <button className="icon-button" onClick={close} title="关闭">
          <X size={16} />
        </button>
      </aside>
    </main>
  );
}

function useStandupState(runtime: WidgetComponentProps["runtime"]) {
  return useWidgetStorage(runtime, STATE_KEY, defaultStandup);
}

function openStandupToast(runtime: WidgetComponentProps["runtime"]) {
  const bounds = getScreenBounds();
  const width = 380;
  const height = 124;
  const margin = 24;

  return runtime.overlay.open("toast", {
    label: "standup-toast",
    window: {
      width,
      height,
      x: bounds.left + bounds.width - width - margin,
      y: bounds.top + bounds.height - height - margin,
      clickThrough: false,
      transparent: true,
      focused: false
    }
  });
}

function minutesUntilNextReminder(config: StandupReminderState, now = new Date()): number {
  if (!config.enabled) return Number.POSITIVE_INFINITY;
  if (!config.lastTriggeredAt) return 0;

  const last = new Date(config.lastTriggeredAt).getTime();
  if (Number.isNaN(last)) return 0;

  const elapsed = (now.getTime() - last) / 60_000;
  return Math.max(0, Math.ceil(config.intervalMinutes - elapsed));
}

function shouldTriggerReminder(config: StandupReminderState, now = new Date()): boolean {
  return minutesUntilNextReminder(config, now) === 0;
}

function nextReminderCopy(minutes: number): string {
  if (minutes === Number.POSITIVE_INFINITY) return "已暂停";
  if (minutes <= 0) return "现在站起来活动";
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
