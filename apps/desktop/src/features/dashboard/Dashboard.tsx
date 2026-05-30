import { Bell, CheckCircle2, Coffee, Droplets, Plane, Timer } from "lucide-react";
import { minutesUntilNextReminder, nextReminderCopy, type ReminderConfig } from "../../lib/reminders";
import type { AppSettings } from "../../types";

export function Dashboard({
  hydration,
  standup,
  settings,
  onFlyover,
  onHydrationNow,
  onStandupNow
}: {
  hydration: ReminderConfig;
  standup: ReminderConfig;
  settings: AppSettings;
  onFlyover: (message?: string) => void;
  onHydrationNow: () => void;
  onStandupNow: () => void;
}) {
  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Workday cockpit</p>
          <h1>让桌面提醒有一点人味儿</h1>
        </div>
        <button className="primary-action" onClick={() => onFlyover()}>
          <Plane size={18} />
          飞一次
        </button>
      </div>

      <div className="flight-strip">
        <div className="flight-track">
          <div className="mini-plane">
            <Plane size={32} />
          </div>
          <div className="message-ribbon">先别急，保存一下手头工作</div>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="metric-card accent-water">
          <div className="metric-icon">
            <Droplets size={22} />
          </div>
          <span>喝水提醒</span>
          <strong>{nextReminderCopy("hydration", minutesUntilNextReminder(hydration))}</strong>
          <button className="ghost-button" onClick={onHydrationNow}>
            <Coffee size={16} />
            喝过了
          </button>
        </section>

        <section className="metric-card accent-stand">
          <div className="metric-icon">
            <Timer size={22} />
          </div>
          <span>站立提醒</span>
          <strong>{nextReminderCopy("standup", minutesUntilNextReminder(standup))}</strong>
          <button className="ghost-button" onClick={onStandupNow}>
            <CheckCircle2 size={16} />
            活动一下
          </button>
        </section>

        <section className="metric-card accent-focus">
          <div className="metric-icon">
            <Bell size={22} />
          </div>
          <span>免打扰</span>
          <strong>{settings.quietMode ? "已开启" : "未开启"}</strong>
          <small>{settings.workStart} - {settings.workEnd}</small>
        </section>
      </div>
    </section>
  );
}
