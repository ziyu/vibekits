import { describe, expect, it } from "vitest";
import { minutesUntilNextReminder, shouldTriggerReminder } from "./reminders";

describe("reminder helpers", () => {
  it("triggers immediately when no previous run exists", () => {
    expect(shouldTriggerReminder({ enabled: true, intervalMinutes: 50 })).toBe(true);
  });

  it("calculates remaining minutes from the last trigger", () => {
    const now = new Date("2026-05-30T10:30:00.000Z");
    const lastTriggeredAt = "2026-05-30T10:00:00.000Z";

    expect(minutesUntilNextReminder({ enabled: true, intervalMinutes: 45, lastTriggeredAt }, now)).toBe(15);
  });

  it("never triggers disabled reminders", () => {
    expect(minutesUntilNextReminder({ enabled: false, intervalMinutes: 10 })).toBe(Number.POSITIVE_INFINITY);
  });
});
