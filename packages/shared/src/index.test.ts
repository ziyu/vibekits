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
});
