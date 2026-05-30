import { PackagePlus, Pause, Play, Trash2, Upload } from "lucide-react";
import type { WidgetInstallRecord } from "@working-kit/shared";
import { iconForWidget } from "../../lib/widgetIcons";

export function WidgetManager({
  widgets,
  onImportDemo,
  onImportNative,
  onToggle,
  onUninstall
}: {
  widgets: WidgetInstallRecord[];
  onImportDemo: () => void;
  onImportNative: (kind: "folder" | "zip") => void;
  onToggle: (widget: WidgetInstallRecord) => void;
  onUninstall: (widget: WidgetInstallRecord) => void;
}) {
  return (
    <section className="page-stack">
      <div className="topbar">
        <div>
          <p className="eyebrow">Widget registry</p>
          <h1>挂件可装、可停、可卸</h1>
        </div>
        <div className="toolbar">
          <button className="secondary-action" onClick={onImportDemo}>
            <PackagePlus size={17} />
            示例插件
          </button>
          <button className="secondary-action" onClick={() => onImportNative("folder")}>
            <Upload size={17} />
            文件夹
          </button>
          <button className="primary-action" onClick={() => onImportNative("zip")}>
            <Upload size={17} />
            ZIP
          </button>
        </div>
      </div>

      <div className="widget-grid">
        {widgets.map((widget) => (
          <article className="widget-card" key={widget.manifest.id}>
            <div className="widget-card-head">
              <div className="widget-avatar">
                {iconForWidget(widget.manifest.icon)}
              </div>
              <div>
                <strong>{widget.manifest.name}</strong>
                <span>{widget.manifest.version} · {widget.source}</span>
              </div>
            </div>
            <p>{widget.manifest.description}</p>
            <div className="permission-row">
              {widget.manifest.permissions.map((permission) => (
                <span key={permission}>{permission}</span>
              ))}
            </div>
            <div className="widget-actions">
              <button className={widget.enabled ? "toggle-on" : "toggle-off"} onClick={() => onToggle(widget)}>
                {widget.enabled ? <Pause size={16} /> : <Play size={16} />}
                {widget.enabled ? "暂停" : "启用"}
              </button>
              <button className="icon-button" disabled={widget.builtIn} title="卸载挂件" onClick={() => onUninstall(widget)}>
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
