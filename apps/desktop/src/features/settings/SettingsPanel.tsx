import { Bell, Clock, Droplets, Power, ShieldCheck, Timer } from "lucide-react";
import { RangeRow, ToggleRow } from "../../components/FormRows";
import type { ReminderConfig } from "../../lib/reminders";
import type { AppSettings } from "../../types";

export function SettingsPanel({
  settings,
  hydration,
  standup,
  onSettingsChange,
  onAutostartChange,
  onHydrationChange,
  onStandupChange
}: {
  settings: AppSettings;
  hydration: ReminderConfig;
  standup: ReminderConfig;
  onSettingsChange: (settings: AppSettings) => void;
  onAutostartChange: (enabled: boolean) => void;
  onHydrationChange: (config: ReminderConfig) => void;
  onStandupChange: (config: ReminderConfig) => void;
}) {
  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Preferences</p>
          <h1>把提醒调成刚刚好</h1>
        </div>
      </div>

      <div className="settings-grid">
        <section className="settings-panel">
          <h2><ShieldCheck size={18} /> 全局</h2>
          <ToggleRow
            checked={settings.quietMode}
            icon={<Bell size={17} />}
            label="免打扰"
            onChange={(checked) => onSettingsChange({ ...settings, quietMode: checked })}
          />
          <ToggleRow
            checked={settings.autostart}
            icon={<Power size={17} />}
            label="开机启动"
            onChange={onAutostartChange}
          />
          <label className="field-row">
            <Clock size={17} />
            工作开始
            <input
              type="time"
              value={settings.workStart}
              onChange={(event) => onSettingsChange({ ...settings, workStart: event.target.value })}
            />
          </label>
          <label className="field-row">
            <Clock size={17} />
            工作结束
            <input
              type="time"
              value={settings.workEnd}
              onChange={(event) => onSettingsChange({ ...settings, workEnd: event.target.value })}
            />
          </label>
        </section>

        <section className="settings-panel">
          <h2><Droplets size={18} /> 提醒节奏</h2>
          <RangeRow
            label="喝水间隔"
            value={hydration.intervalMinutes}
            min={20}
            max={120}
            suffix="分钟"
            onChange={(value) => onHydrationChange({ ...hydration, intervalMinutes: value })}
          />
          <RangeRow
            label="站立间隔"
            value={standup.intervalMinutes}
            min={30}
            max={150}
            suffix="分钟"
            onChange={(value) => onStandupChange({ ...standup, intervalMinutes: value })}
          />
          <RangeRow
            label="动画强度"
            value={settings.animationLevel}
            min={20}
            max={100}
            suffix="%"
            onChange={(value) => onSettingsChange({ ...settings, animationLevel: value })}
          />
          <ToggleRow
            checked={hydration.enabled}
            icon={<Droplets size={17} />}
            label="喝水提醒"
            onChange={(checked) => onHydrationChange({ ...hydration, enabled: checked })}
          />
          <ToggleRow
            checked={standup.enabled}
            icon={<Timer size={17} />}
            label="站立提醒"
            onChange={(checked) => onStandupChange({ ...standup, enabled: checked })}
          />
        </section>
      </div>
    </section>
  );
}
