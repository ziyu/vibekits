import { describe, expect, it } from "vitest";
import { validateWidgetManifest } from "@working-kit/shared";
import { builtInWidgetManifests } from "./index";

describe("built-in widget manifests", () => {
  it("all pass the shared manifest contract", () => {
    for (const manifest of builtInWidgetManifests) {
      expect(validateWidgetManifest(manifest), manifest.id).toEqual({ ok: true, errors: [] });
    }
  });
});
