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
      widgetId: "com.workingkit.test",
      bridge: { invoke }
    });

    await client.storage.set("note", "Ship it");

    expect(invoke).toHaveBeenCalledWith(
      expect.objectContaining({
        widgetId: "com.workingkit.test",
        capability: "storage",
        method: "set",
        payload: { key: "note", value: "Ship it" }
      })
    );
  });

  it("validates install record id against the manifest", () => {
    expect(() =>
      defineWidgetModule({
        manifest: {
          id: "com.workingkit.good",
          name: "Good",
          version: "1.0.0",
          description: "Good widget",
          author: "Working Kit",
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
            id: "com.workingkit.bad",
            name: "Good",
            version: "1.0.0",
            description: "Good widget",
            author: "Working Kit",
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
          source: "built-in",
          enabled: true,
          installedAt: "built-in",
          builtIn: true
        },
        activate: () => []
      })
    ).toThrow("record id");
  });

  it("creates and parses namespaced widget overlay routes", () => {
    const route = createWidgetOverlayRoute("com.workingkit.note", "card", "note 1");
    const url = new URL(`wk://local/#${route}?mode=compact`);
    const [path = "", query = ""] = url.hash.replace(/^#\/?/, "").split("?");
    const parsed = {
      kind: "widget" as const,
      segments: path.split("/").filter(Boolean).slice(1),
      params: new URLSearchParams(query)
    };

    expect(route).toBe("/overlay/widget/com.workingkit.note/card/note%201");
    expect(parseWidgetOverlayRoute(parsed)).toEqual({
      widgetId: "com.workingkit.note",
      surface: "card",
      segments: ["note 1"],
      params: parsed.params
    });
    expect(getWidgetOverlaySegments(parsed, "com.workingkit.note", "card")).toEqual(["note 1"]);
    expect(parsed.params.get("mode")).toBe("compact");
  });
});
