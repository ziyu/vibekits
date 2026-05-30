import { Droplets, Plane, StickyNote, Timer } from "lucide-react";

export function iconForWidget(icon: string) {
  if (icon.includes("droplet")) return <Droplets size={22} />;
  if (icon.includes("note")) return <StickyNote size={22} />;
  if (icon.includes("standing")) return <Timer size={22} />;
  return <Plane size={22} />;
}
