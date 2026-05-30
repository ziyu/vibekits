export interface ReminderConfig {
  enabled: boolean;
  intervalMinutes: number;
  lastTriggeredAt?: string;
}

export function minutesUntilNextReminder(config: ReminderConfig, now = new Date()): number {
  if (!config.enabled) return Number.POSITIVE_INFINITY;
  if (!config.lastTriggeredAt) return 0;

  const last = new Date(config.lastTriggeredAt).getTime();
  if (Number.isNaN(last)) return 0;

  const elapsed = (now.getTime() - last) / 60_000;
  return Math.max(0, Math.ceil(config.intervalMinutes - elapsed));
}

export function shouldTriggerReminder(config: ReminderConfig, now = new Date()): boolean {
  return minutesUntilNextReminder(config, now) === 0;
}

export function nextReminderCopy(kind: "hydration" | "standup", minutes: number): string {
  if (minutes === Number.POSITIVE_INFINITY) return "已暂停";
  if (minutes <= 0) return kind === "hydration" ? "现在就喝一口" : "现在站起来活动";
  return `${minutes} 分钟后`;
}
