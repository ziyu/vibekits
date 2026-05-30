import type { ReactNode } from "react";
import { Bell } from "lucide-react";
import type { AppSettings } from "../../types";

export function Dashboard({
  settings,
  widgetHeroes,
  widgetCards
}: {
  settings: AppSettings;
  widgetHeroes: ReactNode[];
  widgetCards: ReactNode[];
}) {
  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Workday cockpit</p>
          <h1>让桌面提醒有一点人味儿</h1>
        </div>
      </div>

      {widgetHeroes}

      <div className="dashboard-grid">
        {widgetCards}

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
