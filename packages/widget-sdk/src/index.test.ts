import { describe, expect, it, vi } from "vitest";
import {
  createWidgetClient,
  createWidgetOverlayRoute,
  defineWidgetModule,
  getWidgetOverlaySegments,
  parseWidgetOverlayRoute
} from "./index";

describe("widget sdk", () => {
  it("wraps restricted bridge calls with widget identity", async () => {
    const invoke = vi.fn().mockResolvedValue("saved");
    const client = createWidgetClient({
      widgetId: "com.vibekits.test",
      bridge: { invoke }
    });

    await client.storage.set("note", "Ship it");

    expect(invoke).toHaveBeenCalledWith(
      expect.objectContaining({
        widgetId: "com.vibekits.test",
        capability: "storage",
        method: "set",
        payload: { key: "note", value: "Ship it" }
      })
    );
  });

  it("wraps current window bridge calls with the window capability", async () => {
    const invoke = vi.fn().mockResolvedValue({ x: 12, y: 24 });
    const client = createWidgetClient({
      widgetId: "com.vibekits.test",
      bridge: { invoke }
    });

    await expect(client.window.positionCurrent()).resolves.toEqual({ x: 12, y: 24 });
    await client.window.resizeCurrent({ width: 320, height: 240 });

    expect(invoke).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        widgetId: "com.vibekits.test",
        capability: "window",
        method: "positionCurrent",
        payload: {}
      })
    );
    expect(invoke).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        widgetId: "com.vibekits.test",
        capability: "window",
        method: "resizeCurrent",
        payload: { width: 320, height: 240 }
      })
    );
  });

  it("validates install record id against the manifest", () => {
    expect(() =>
      defineWidgetModule({
        manifest: {
          id: "com.vibekits.good",
          name: "Good",
          version: "1.0.0",
          description: "Good widget",
          author: "VibeKits",
          entry: "index.html",
          icon: "icon",
          permissions: ["storage"],
          defaultWindow: {
            kind: "overlay",
            width: 120,
            height: 80,
            position: "hidden",
            transparent: true,
            clickThrough: false
          },
          settingsSchema: {}
        },
        record: {
          manifest: {
            id: "com.vibekits.bad",
            name: "Good",
            version: "1.0.0",
            description: "Good widget",
            author: "VibeKits",
            entry: "index.html",
            icon: "icon",
            permissions: ["storage"],
            defaultWindow: {
              kind: "overlay",
              width: 120,
              height: 80,
              position: "hidden",
              transparent: true,
              clickThrough: false
            },
            settingsSchema: {}
          },
          source: "preinstalled-zip",
          enabled: true,
          installedAt: "preinstalled"
        },
        activate: () => []
      })
    ).toThrow("record id");
  });

  it("creates and parses namespaced widget overlay routes", () => {
    const route = createWidgetOverlayRoute("com.vibekits.note", "card", "note 1");
    const url = new URL(`wk://local/#${route}?mode=compact`);
    const [path = "", query = ""] = url.hash.replace(/^#\/?/, "").split("?");
    const parsed = {
      kind: "widget" as const,
      segments: path.split("/").filter(Boolean).slice(1),
      params: new URLSearchParams(query)
    };

    expect(route).toBe("/overlay/widget/com.vibekits.note/card/note%201");
    expect(parseWidgetOverlayRoute(parsed)).toEqual({
      widgetId: "com.vibekits.note",
      surface: "card",
      segments: ["note 1"],
      params: parsed.params
    });
    expect(getWidgetOverlaySegments(parsed, "com.vibekits.note", "card")).toEqual(["note 1"]);
    expect(parsed.params.get("mode")).toBe("compact");
  });
});
