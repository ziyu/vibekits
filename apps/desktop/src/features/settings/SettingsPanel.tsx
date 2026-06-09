import { isValidElement, useEffect, useMemo, useState, type ReactNode } from "react";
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
  const widgetTabs = useMemo(
    () => widgetSections.map((section, index) => ({
      id: `widget-${index}`,
      label: getWidgetSectionLabel(section, index),
      section
    })),
    [widgetSections]
  );
  const [activeTab, setActiveTab] = useState("global");
  const activeWidgetTab = widgetTabs.find((tab) => tab.id === activeTab);

  useEffect(() => {
    if (activeTab !== "global" && !activeWidgetTab) setActiveTab("global");
  }, [activeTab, activeWidgetTab]);

  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Preferences</p>
          <h1>把提醒调成刚刚好</h1>
        </div>
      </div>

      <div className="settings-tabs" role="tablist" aria-label="设置分类">
        <button
          aria-selected={activeTab === "global"}
          className={activeTab === "global" ? "settings-tab active" : "settings-tab"}
          onClick={() => setActiveTab("global")}
          role="tab"
        >
          全局
        </button>
        {widgetTabs.map((tab) => (
          <button
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? "settings-tab active" : "settings-tab"}
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            role="tab"
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="settings-tab-panel">
        {activeTab === "global" || !activeWidgetTab ? (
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
        ) : (
          activeWidgetTab.section
        )}
      </div>
    </section>
  );
}

function getWidgetSectionLabel(section: ReactNode, index: number) {
  if (
    isValidElement(section) &&
    section.props &&
    typeof section.props === "object" &&
    "contribution" in section.props &&
    section.props.contribution &&
    typeof section.props.contribution === "object" &&
    "label" in section.props.contribution &&
    typeof section.props.contribution.label === "string"
  ) {
    return section.props.contribution.label;
  }
  return `挂件 ${index + 1}`;
}
