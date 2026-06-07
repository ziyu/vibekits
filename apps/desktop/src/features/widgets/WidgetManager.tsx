import { ExternalLink, Pause, Play, Trash2, Upload } from "lucide-react";
import type { WidgetInstallRecord } from "@working-kit/shared";
import { iconForWidget } from "../../lib/widgetIcons";
import { getWidgetContributions, type ResolvedWidget, type ResolvedWidgetContribution } from "../../widgets/registry";

export function WidgetManager({
  widgets,
  onImportNative,
  onOpen,
  onToggle,
  onUninstall
}: {
  widgets: ResolvedWidget[];
  onImportNative: (kind: "folder" | "zip") => void;
  onOpen: (widget: ResolvedWidget, contribution?: ResolvedWidgetContribution) => void;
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
                <span>{widget.manifest.version} · {widget.record.source}</span>
              </div>
            </div>
            <p>{widget.manifest.description}</p>
            <div className="permission-row">
              {widget.manifest.permissions.map((permission) => (
                <span key={permission}>{permission}</span>
              ))}
            </div>
            {getWidgetContributions(widget).length > 0 && (
              <div className="contribution-row">
                {getWidgetContributions(widget).map((contribution) => (
                  <span key={`${contribution.slot}:${contribution.id}`}>{contribution.slot}</span>
                ))}
              </div>
            )}
            <div className="widget-actions">
              <div className="widget-action-group">
                <button className={widget.record.enabled ? "toggle-on" : "toggle-off"} onClick={() => onToggle(widget.record)}>
                  {widget.record.enabled ? <Pause size={16} /> : <Play size={16} />}
                  {widget.record.enabled ? "暂停" : "启用"}
                </button>
                {getWidgetContributions(widget, "widget.action").map((contribution) => (
                  <button className="ghost-button compact-button" disabled={!widget.record.enabled} key={contribution.id} onClick={() => onOpen(widget, contribution)}>
                    <ExternalLink size={15} />
                    {contribution.label}
                  </button>
                ))}
              </div>
              <button
                className="icon-button"
                disabled={widget.record.source === "preinstalled-zip"}
                title={widget.record.source === "preinstalled-zip" ? "预装挂件可以暂停，不能从应用包中卸载" : "卸载挂件"}
                onClick={() => onUninstall(widget.record)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
