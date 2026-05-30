import { useEffect, useState } from "react";
import type { OverlayRoute } from "../types";

export function useOverlayRoute(): OverlayRoute {
  const [route, setRoute] = useState<OverlayRoute>(() => parseOverlayRoute());

  useEffect(() => {
    const onHashChange = () => setRoute(parseOverlayRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return route;
}

export function useOverlayDocumentMode(enabled: boolean) {
  useEffect(() => {
    document.documentElement.classList.toggle("overlay-document", enabled);
    document.body.classList.toggle("overlay-document", enabled);

    return () => {
      document.documentElement.classList.remove("overlay-document");
      document.body.classList.remove("overlay-document");
    };
  }, [enabled]);
}

function parseOverlayRoute(): OverlayRoute {
  const hash = window.location.hash.replace(/^#\/?/, "");
  const [path = "", query = ""] = hash.split("?");
  const params = new URLSearchParams(query);
  const parts = path.split("/").filter(Boolean);

  if (parts[0] !== "overlay") return { kind: "control" };
  if (parts[1] === "flight") {
    return { kind: "flight", message: params.get("message") ?? "先别急，保存一下手头工作" };
  }
  if (parts[1] === "reminder" && (parts[2] === "hydration" || parts[2] === "standup")) {
    return { kind: "reminder", reminder: parts[2] };
  }
  if (parts[1] === "note" && parts[2]) {
    return { kind: "note", noteId: parts[2] };
  }

  return { kind: "control" };
}
