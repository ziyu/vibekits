import type { ReactNode } from "react";
import { Bell, Clock, Power, ShieldCheck } from "lucide-react";
import { ToggleRow } from "../../components/FormRows";
import type { AppSettings } from "../../types";

export function SettingsPanel({
  settings,
  widgetSections,
  onSettingsChange,
  onAutostartChange
}: {
  settings: AppSettings;
  widgetSections: ReactNode[];
  onSettingsChange: (settings: AppSettings) => void;
  onAutostartChange: (enabled: boolean) => void;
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

        {widgetSections}
      </div>
    </section>
  );
}
