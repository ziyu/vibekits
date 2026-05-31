import { describe, expect, it } from "vitest";
import { assertWidgetManifest, validateWidgetManifest } from "./index";

const validManifest = {
  id: "com.workingkit.test",
  name: "Test Widget",
  version: "1.0.0",
  description: "A manifest used by unit tests.",
  author: "Working Kit",
  entry: "index.html",
  icon: "icon.svg",
  permissions: ["storage", "overlay"],
  defaultWindow: {
    kind: "overlay",
    width: 320,
    height: 160,
    position: "bottom-left",
    transparent: true,
    clickThrough: false
  },
  settingsSchema: {}
};

describe("widget manifest validation", () => {
  it("accepts a valid manifest", () => {
    expect(validateWidgetManifest(validManifest)).toEqual({ ok: true, errors: [] });
    expect(assertWidgetManifest(validManifest).id).toBe("com.workingkit.test");
  });

  it("accepts generic UI contribution declarations", () => {
    const result = validateWidgetManifest({
      ...validManifest,
      contributions: [
        {
          id: "quick-open",
          slot: "widget.action",
          label: "Open",
          surface: "main"
        },
        {
          id: "dashboard",
          slot: "dashboard.card",
          label: "Dashboard Card",
          surface: "main"
        }
      ],
      surfaces: {
        main: {
          entry: "index.html",
          renderer: "iframe"
        },
        module: {
          entry: "module.js",
          renderer: "module"
        },
        builtin: {
          entry: "module.tsx",
          renderer: "react-module"
        }
      }
    });

    expect(result).toEqual({ ok: true, errors: [] });
  });

  it("rejects unsupported permissions and unsafe entry paths", () => {
    const result = validateWidgetManifest({
      ...validManifest,
      entry: "../escape.html",
      permissions: ["storage", "native"]
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContain("entry must be a relative path inside the widget package");
    expect(result.errors).toContain("unsupported permission: native");
  });

  it("rejects invalid contribution declarations", () => {
    const result = validateWidgetManifest({
      ...validManifest,
      contributions: [
        {
          id: "bad",
          slot: "unknown.slot",
          label: "Bad",
          surface: "../escape"
        }
      ]
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContain("unsupported contribution slot: unknown.slot");
    expect(result.errors).toContain("contribution surface must be a relative surface name");
  });

  it("rejects invalid surface renderers", () => {
    const result = validateWidgetManifest({
      ...validManifest,
      surfaces: {
        main: {
          entry: "index.html",
          renderer: "native"
        }
      }
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toContain("unsupported surface renderer: native");
  });
});
