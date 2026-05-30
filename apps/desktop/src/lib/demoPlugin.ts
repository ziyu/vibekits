import type { WidgetInstallRecord, WidgetManifest } from "@working-kit/shared";

export const tinyPlaneManifest: WidgetManifest = {
  id: "com.example.tiny-plane",
  name: "Tiny Plane",
  version: "1.0.0",
  description: "一个最小第三方飞行提示示例。",
  author: "Example Studio",
  entry: "index.html",
  icon: "plane",
  permissions: ["overlay", "settings"],
  defaultWindow: {
    kind: "overlay",
    width: 620,
    height: 120,
    position: "center-flyover",
    transparent: true,
    clickThrough: true
  },
  settingsSchema: {
    message: { type: "string", default: "Stand by for a tiny useful thought" }
  }
};

export function createDemoPluginRecord(): WidgetInstallRecord {
  return {
    manifest: tinyPlaneManifest,
    source: "demo",
    enabled: true,
    installedAt: new Date().toISOString(),
    builtIn: false
  };
}
