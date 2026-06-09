#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ids;
mod models;
mod plugins;
mod storage;
mod tray;
mod widget_api;
mod windowing;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            plugins::sync_preinstalled_widgets_inner(app.handle())?;
            tray::setup_tray(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            plugins::list_installed_plugins,
            plugins::sync_preinstalled_widgets,
            plugins::install_widget_from_path,
            plugins::reload_widget_from_source,
            plugins::uninstall_widget,
            plugins::set_widget_enabled,
            plugins::read_widget_entry,
            widget_api::widget_storage_get,
            widget_api::widget_storage_set,
            widget_api::widget_storage_delete,
            widget_api::widget_settings_get,
            widget_api::widget_settings_set,
            widget_api::widget_schedule_save,
            windowing::create_overlay_window,
            windowing::set_overlay_click_through,
            windowing::close_overlay_window,
            windowing::close_current_window,
            windowing::start_drag_current_window,
            windowing::current_window_position,
            windowing::resize_current_window
        ])
        .run(tauri::generate_context!())
        .expect("error while running VibeKits");
}
