use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use crate::{
    ids::{safe_widget_id, safe_window_label},
    plugins::authorize,
};

#[tauri::command]
pub(crate) async fn create_overlay_window(
    app: AppHandle,
    widget_id: String,
    route: String,
    width: f64,
    height: f64,
    x: f64,
    y: f64,
    click_through: bool,
    label: Option<String>,
    transparent: Option<bool>,
    decorations: Option<bool>,
    resizable: Option<bool>,
    focused: Option<bool>,
) -> Result<String, String> {
    authorize(&app, &widget_id, "overlay")?;

    let label = label
        .map(|value| format!("widget-{}", safe_window_label(&value)))
        .unwrap_or_else(|| format!("widget-{}", safe_widget_id(&widget_id)));
    if let Some(window) = app.get_webview_window(&label) {
        window.show().map_err(to_string)?;
        if focused.unwrap_or(false) {
            window.set_focus().map_err(to_string)?;
        }
        return Ok(label);
    }

    let route = route.trim_start_matches('/');
    let url = WebviewUrl::App(format!("index.html#/{}", route).into());
    let window = WebviewWindowBuilder::new(&app, label.clone(), url)
        .title(format!("Working Kit - {}", widget_id))
        .inner_size(width, height)
        .position(x, y)
        .decorations(decorations.unwrap_or(false))
        .transparent(transparent.unwrap_or(true))
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(resizable.unwrap_or(false))
        .focused(focused.unwrap_or(false))
        .shadow(false)
        .build()
        .map_err(to_string)?;

    window
        .set_ignore_cursor_events(click_through)
        .map_err(to_string)?;
    Ok(label)
}

#[tauri::command]
pub(crate) fn set_overlay_click_through(
    app: AppHandle,
    label: String,
    enabled: bool,
) -> Result<(), String> {
    let window = app
        .get_webview_window(&label)
        .ok_or("overlay window was not found")?;
    window.set_ignore_cursor_events(enabled).map_err(to_string)
}

#[tauri::command]
pub(crate) fn close_overlay_window(app: AppHandle, label: String) -> Result<(), String> {
    let window = app
        .get_webview_window(&label)
        .ok_or("overlay window was not found")?;
    window.close().map_err(to_string)
}

#[tauri::command]
pub(crate) fn close_current_window(window: WebviewWindow) -> Result<(), String> {
    window.close().map_err(to_string)
}

#[tauri::command]
pub(crate) fn start_drag_current_window(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(to_string)
}

fn to_string(error: impl std::fmt::Display) -> String {
    error.to_string()
}
