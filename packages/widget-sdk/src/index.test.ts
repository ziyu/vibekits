import { describe, expect, it, vi } from "vitest";
import { createWidgetClient } from "./index";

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
});
