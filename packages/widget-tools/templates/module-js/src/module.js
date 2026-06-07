export function mount(context) {
  const { container, contribution, runtime, surface } = context;
  const root = document.createElement("section");
  root.style.cssText = [
    "box-sizing:border-box",
    "width:100%",
    "height:100%",
    "padding:18px",
    "border:2px solid #242933",
    "border-radius:8px",
    "background:#fffdf4",
    "color:#242933",
    "font-family:system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif"
  ].join(";");

  const title = document.createElement("h2");
  title.textContent = contribution?.label ?? "My Widget";
  title.style.cssText = "margin:0 0 8px;font-size:22px;line-height:1.2";

  const body = document.createElement("p");
  body.textContent =
    surface.id === "overlay"
      ? "This is a custom overlay surface from a module widget."
      : "This dashboard/settings surface is rendered by the widget package.";
  body.style.cssText = "margin:0 0 14px;font-size:14px;line-height:1.45";

  const button = document.createElement("button");
  button.textContent = surface.id === "overlay" ? "Close" : "Open Overlay";
  button.style.cssText =
    "border:2px solid #242933;border-radius:8px;background:#9edccc;padding:8px 12px;font-weight:700;cursor:pointer";
  button.addEventListener("click", () => {
    if (surface.id === "overlay") {
      runtime.window.closeCurrent();
    } else {
      runtime.overlay.open("overlay");
    }
  });

  root.append(title, body, button);
  container.replaceChildren(root);
  runtime.logger.info("module widget mounted", { surface: surface.id });

  return () => root.remove();
}
