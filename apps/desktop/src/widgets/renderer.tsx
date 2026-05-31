import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { ExternalLink, PackageOpen } from "lucide-react";
import type { WidgetContributionSlot } from "@working-kit/shared";
import {
  createWidgetOverlayRoute,
  parseWidgetOverlayRoute,
  type OverlayRoute,
  type WidgetOverlayInstance,
  type WidgetRoute,
  type WidgetRuntime
} from "@working-kit/widget-sdk";
import { showNativeOverlay, type WidgetEntryDocument } from "../lib/native";
import type { WidgetComponentProps, WidgetOverlayComponentProps } from "@working-kit/widget-react";
import {
  createPermissionedWidgetRuntime,
  handleWidgetBridgeCall,
  injectWidgetHostBridge,
  isWidgetBridgeRequest,
  postBridgeResponse
} from "./bridge";
import type {
  RenderableSlot,
  ResolvedWidget,
  ResolvedWidgetContribution,
  ResolvedWidgetSurface,
  WidgetRenderContext,
  WidgetTabRender
} from "./types";

interface WidgetSurfaceProps {
  widget: ResolvedWidget;
  contribution?: ResolvedWidgetContribution;
  surface?: ResolvedWidgetSurface;
  runtime: WidgetRuntime;
  route?: WidgetRoute;
  className?: string;
  onClose?: () => void;
  onOpen?: (widget: ResolvedWidget, contribution?: ResolvedWidgetContribution) => void;
}

interface WidgetFrameProps {
  widget: ResolvedWidget;
  surface: ResolvedWidgetSurface;
  runtime: WidgetRuntime;
  contribution?: ResolvedWidgetContribution;
  route?: WidgetRoute;
  className?: string;
  onClose?: () => void;
}

interface WidgetModuleMountContext {
  baseUrl: string;
  container: HTMLElement;
  contribution?: ResolvedWidgetContribution;
  route?: WidgetRoute;
  runtime: WidgetRuntime;
  surface: ResolvedWidgetSurface;
  widget: {
    id: string;
    name: string;
    version: string;
    manifest: ResolvedWidget["manifest"];
  };
}

interface WidgetModuleSurfaceModule {
  default?: unknown;
  mount?: (context: WidgetModuleMountContext) => void | (() => void);
}

export function renderSlot(
  widgets: ResolvedWidget[],
  slot: RenderableSlot,
  context: WidgetRenderContext,
  onOpen?: (widget: ResolvedWidget, contribution?: ResolvedWidgetContribution) => void
): ReactNode[] {
  return widgets.flatMap((widget) =>
    widget.record.enabled ? widget.contributions
      .filter((contribution) => contribution.slot === slot)
      .map((contribution) => (
        <WidgetSurface
          contribution={contribution}
          key={`${widget.manifest.id}:${contribution.slot}:${contribution.id}`}
          onOpen={onOpen}
          runtime={context.getRuntime(widget.manifest.id)}
          widget={widget}
        />
      )) : []
  );
}

export function getWidgetTabs(widgets: ResolvedWidget[], context: WidgetRenderContext): WidgetTabRender[] {
  return widgets.flatMap((widget) =>
    widget.record.enabled ? widget.contributions
      .filter((contribution) => contribution.slot === "nav.tab")
      .map((contribution) => ({
        id: `${widget.manifest.id}:${contribution.id}`,
        label: contribution.label,
        icon: contribution.iconNode,
        render: () => (
          <WidgetSurface
            contribution={contribution}
            runtime={context.getRuntime(widget.manifest.id)}
            widget={widget}
          />
        )
      })) : []
  );
}

export function renderWidgetOverlayRoute(
  route: OverlayRoute,
  widgets: ResolvedWidget[],
  context: WidgetRenderContext
): ReactNode | null {
  const widgetRoute = parseWidgetOverlayRoute(route);
  if (!widgetRoute) return null;

  const widget = widgets.find((item) => item.manifest.id === widgetRoute.widgetId);
  if (!widget || !widget.record.enabled) return null;

  const contribution = widget.contributions.find(
    (item) => item.slot === "overlay.route" && item.surface === widgetRoute.surface
  );
  const surface = widget.surfaces[widgetRoute.surface];
  if (!surface) return null;

  return (
    <div className="desktop-overlay widget-overlay-surface">
      <WidgetSurface
        contribution={contribution}
        route={widgetRoute}
        runtime={context.getRuntime(widget.manifest.id)}
        surface={surface}
        widget={widget}
      />
    </div>
  );
}

export function renderWidgetOverlayInstance(
  overlay: WidgetOverlayInstance,
  widgets: ResolvedWidget[],
  context: WidgetRenderContext
): ReactNode | null {
  const widget = widgets.find((item) => item.manifest.id === overlay.widgetId);
  if (!widget || !widget.record.enabled) return null;

  const contribution = widget.contributions.find(
    (item) => item.slot === "overlay.route" && item.surface === overlay.surface
  );
  const surface = widget.surfaces[overlay.surface];
  if (!surface) return null;

  return (
    <WidgetSurface
      contribution={contribution}
      route={overlay}
      runtime={context.getRuntime(widget.manifest.id)}
      surface={surface}
      widget={widget}
    />
  );
}

export async function openWidgetSurface(widget: ResolvedWidget, contribution?: ResolvedWidgetContribution): Promise<boolean> {
  if (!widget.record.enabled || !widget.manifest.permissions.includes("overlay")) return false;

  const surfaceId = contribution?.surface ?? "main";
  const surface = widget.surfaces[surfaceId] ?? widget.surfaces.main;
  if (!surface) return false;

  const windowDefaults = surface.window ?? widget.manifest.defaultWindow;
  const { x, y } = getWindowPosition(windowDefaults.width, windowDefaults.height, windowDefaults.position);

  await showNativeOverlay(
    widget.manifest.id,
    createWidgetOverlayRoute(widget.manifest.id, surface.id),
    windowDefaults.width,
    windowDefaults.height,
    {
      clickThrough: windowDefaults.clickThrough,
      decorations: false,
      focused: !windowDefaults.clickThrough,
      label: `widget-${widget.manifest.id}-${surface.id}`,
      resizable: false,
      transparent: windowDefaults.transparent,
      x,
      y
    }
  );

  return true;
}

export function WidgetSurface({
  className,
  contribution,
  onClose,
  onOpen,
  route,
  runtime,
  surface,
  widget
}: WidgetSurfaceProps) {
  const resolvedSurface = surface ?? widget.surfaces[contribution?.surface ?? "main"] ?? widget.surfaces.main;
  if (!resolvedSurface) return null;

  if (resolvedSurface.renderer === "react-module" && contribution?.react) {
    if (contribution.react.overlay && route) {
      const Component = contribution.react.component as ComponentType<WidgetOverlayComponentProps>;
      return <Component runtime={runtime} route={route} />;
    }
    const Component = contribution.react.component as ComponentType<WidgetComponentProps>;
    return <Component runtime={runtime} />;
  }

  if (contribution?.slot === "dashboard.card") {
    return (
      <section className="metric-card external-dashboard-card">
        <div className="external-dashboard-card-head">
          <div className="metric-icon">
            <PackageOpen size={22} />
          </div>
          {onOpen && (
            <button className="ghost-button compact-button" onClick={() => onOpen(widget, contribution)}>
              <ExternalLink size={15} />
              打开
            </button>
          )}
        </div>
        <span>{widget.manifest.name}</span>
        <strong>{contribution.label}</strong>
        <div className="external-dashboard-frame">
          <WidgetFrame contribution={contribution} runtime={runtime} surface={resolvedSurface} widget={widget} />
        </div>
      </section>
    );
  }

  if (contribution?.slot === "settings.section") {
    return (
      <section className="settings-panel external-settings-section">
        <h2>{contribution.label}</h2>
        <div className="external-settings-frame">
          <WidgetFrame contribution={contribution} runtime={runtime} surface={resolvedSurface} widget={widget} />
        </div>
      </section>
    );
  }

  if (contribution?.slot === "nav.tab") {
    return (
      <section className="page-stack external-tab-page">
        <div className="topbar">
          <div>
            <p className="eyebrow">{widget.manifest.name}</p>
            <h1>{contribution.label}</h1>
          </div>
        </div>
        <div className="external-tab-frame">
          <WidgetFrame contribution={contribution} runtime={runtime} surface={resolvedSurface} widget={widget} />
        </div>
      </section>
    );
  }

  return (
    <WidgetFrame
      className={className}
      contribution={contribution}
      onClose={onClose}
      route={route}
      runtime={runtime}
      surface={resolvedSurface}
      widget={widget}
    />
  );
}

export function WidgetFrame(props: WidgetFrameProps) {
  if (props.surface.renderer === "module") {
    return <WidgetModuleSurface {...props} />;
  }

  return <WidgetIframeSurface {...props} />;
}

function WidgetIframeSurface({ className, onClose, runtime, surface, widget }: WidgetFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [entry, setEntry] = useState<WidgetEntryDocument | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEntry(null);
    setError(null);

    const readEntry = surface.readEntry;
    if (!readEntry) {
      setError(`surface renderer '${surface.renderer}' has no entry reader`);
      return () => {
        cancelled = true;
      };
    }

    readEntry()
      .then((nextEntry) => {
        if (cancelled) return;
        if (!nextEntry) {
          setError("iframe surface 只能在桌面运行时加载");
          return;
        }
        setEntry(nextEntry);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [surface]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (!isWidgetBridgeRequest(event.data)) return;

      const { envelope, requestId } = event.data;
      handleWidgetBridgeCall(widget.record, runtime, envelope, onClose)
        .then((result) => postBridgeResponse(iframeRef.current?.contentWindow, { ok: true, requestId, result }))
        .catch((cause: unknown) => {
          postBridgeResponse(iframeRef.current?.contentWindow, {
            error: cause instanceof Error ? cause.message : String(cause),
            ok: false,
            requestId
          });
        });
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onClose, runtime, widget.record]);

  const srcDoc = useMemo(() => (entry ? injectWidgetHostBridge(entry, widget.manifest.id) : ""), [entry, widget.manifest.id]);

  if (error) {
    return (
      <div className={`external-widget-frame external-widget-state ${className ?? ""}`}>
        <PackageOpen size={22} />
        <strong>无法加载挂件 surface</strong>
        <span>{error}</span>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className={`external-widget-frame external-widget-state ${className ?? ""}`}>
        <PackageOpen size={22} />
        <strong>正在加载挂件 surface</strong>
      </div>
    );
  }

  return (
    <iframe
      className={`external-widget-frame ${className ?? ""}`}
      ref={iframeRef}
      sandbox="allow-scripts allow-forms allow-modals"
      srcDoc={srcDoc}
      title={`${widget.manifest.name} - ${surface.id}`}
    />
  );
}

function WidgetModuleSurface({
  className,
  contribution,
  route,
  runtime,
  surface,
  widget
}: WidgetFrameProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let cleanup: void | (() => void);
    let objectUrl: string | null = null;
    const container = mountRef.current;

    setError(null);
    setLoading(true);
    if (!container) return;
    container.replaceChildren();

    const readEntry = surface.readEntry;
    if (!readEntry) {
      setError(`surface renderer '${surface.renderer}' has no entry reader`);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    readEntry()
      .then(async (entry) => {
        if (cancelled) return;
        if (!entry) throw new Error("module surface 只能在桌面运行时加载");

        objectUrl = URL.createObjectURL(
          new Blob([`${entry.html}\n//# sourceURL=${entry.baseUrl}${surface.entry}`], { type: "text/javascript" })
        );
        const module = (await import(/* @vite-ignore */ objectUrl)) as WidgetModuleSurfaceModule;
        if (cancelled) return;

        const mount = resolveModuleMount(module);
        if (!mount) {
          throw new Error("module surface must export mount(context) or default(context)");
        }

        cleanup = mount({
          baseUrl: entry.baseUrl,
          container,
          contribution,
          route,
          runtime: createPermissionedWidgetRuntime(widget.record, runtime),
          surface,
          widget: {
            id: widget.manifest.id,
            manifest: widget.manifest,
            name: widget.manifest.name,
            version: widget.manifest.version
          }
        });
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : String(cause));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (typeof cleanup === "function") cleanup();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      container.replaceChildren();
    };
  }, [contribution, route, runtime, surface, widget]);

  if (error) {
    return (
      <div className={`external-widget-frame external-widget-state ${className ?? ""}`}>
        <PackageOpen size={22} />
        <strong>无法加载 module surface</strong>
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className={`external-widget-frame module-widget-frame ${className ?? ""}`}>
      {loading && (
        <div className="external-widget-state">
          <PackageOpen size={22} />
          <strong>正在加载 module surface</strong>
        </div>
      )}
      <div className="module-widget-root" ref={mountRef} />
    </div>
  );
}

function resolveModuleMount(module: WidgetModuleSurfaceModule) {
  if (typeof module.mount === "function") return module.mount;
  if (typeof module.default === "function") return module.default as WidgetModuleSurfaceModule["mount"];
  if (
    module.default &&
    typeof module.default === "object" &&
    "mount" in module.default &&
    typeof module.default.mount === "function"
  ) {
    return module.default.mount as WidgetModuleSurfaceModule["mount"];
  }
  return null;
}

function getWindowPosition(width: number, height: number, position: string) {
  const availableWidth = window.screen.availWidth || window.innerWidth;
  const availableHeight = window.screen.availHeight || window.innerHeight;
  const margin = 32;

  if (position === "bottom-right") {
    return {
      x: Math.max(margin, availableWidth - width - margin),
      y: Math.max(margin, availableHeight - height - margin)
    };
  }
  if (position === "bottom-left") {
    return { x: margin, y: Math.max(margin, availableHeight - height - margin) };
  }
  if (position === "center-flyover") {
    return {
      x: Math.max(margin, (availableWidth - width) / 2),
      y: Math.max(margin, (availableHeight - height) / 2)
    };
  }
  return { x: 120, y: 160 };
}
