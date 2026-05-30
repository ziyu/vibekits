#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{
    fs,
    fs::File,
    io,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};

const REGISTRY_FILE: &str = "installed_widgets.json";
const PLUGINS_DIR: &str = "plugins";
const DATA_DIR: &str = "widget-data";
const ALLOWED_PERMISSIONS: &[&str] =
    &["storage", "schedule", "overlay", "notification", "settings"];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WidgetManifest {
    id: String,
    name: String,
    version: String,
    description: String,
    author: String,
    entry: String,
    icon: String,
    permissions: Vec<String>,
    default_window: WidgetWindowDefaults,
    settings_schema: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WidgetWindowDefaults {
    kind: String,
    width: f64,
    height: f64,
    position: String,
    transparent: bool,
    click_through: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WidgetInstallRecord {
    manifest: WidgetManifest,
    source: String,
    enabled: bool,
    installed_at: String,
    built_in: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StorageSetPayload {
    widget_id: String,
    key: String,
    value: Value,
}

#[tauri::command]
fn list_installed_plugins(app: AppHandle) -> Result<Vec<WidgetInstallRecord>, String> {
    read_registry(&app)
}

#[tauri::command]
fn install_widget_from_path(app: AppHandle, path: String) -> Result<WidgetInstallRecord, String> {
    let source_path = PathBuf::from(path);
    if !source_path.exists() {
        return Err("selected widget path does not exist".into());
    }

    let app_dir = ensure_app_dir(&app)?;
    let incoming_dir = app_dir
        .join(".incoming")
        .join(format!("widget-{}", now_millis()));
    fs::create_dir_all(&incoming_dir).map_err(to_string)?;

    let source = if source_path.is_dir() {
        copy_dir_all(&source_path, &incoming_dir).map_err(to_string)?;
        "local-folder"
    } else if source_path.extension().and_then(|ext| ext.to_str()) == Some("zip") {
        extract_zip(&source_path, &incoming_dir)?;
        "local-zip"
    } else {
        return Err("widget package must be a folder or .zip file".into());
    };

    let package_root = resolve_package_root(&incoming_dir)?;
    let manifest = read_manifest(&package_root)?;
    validate_manifest(&manifest)?;

    let plugin_dir = app_dir.join(PLUGINS_DIR).join(safe_widget_id(&manifest.id));
    if plugin_dir.exists() {
        fs::remove_dir_all(&plugin_dir).map_err(to_string)?;
    }
    fs::create_dir_all(plugin_dir.parent().ok_or("invalid plugin directory")?)
        .map_err(to_string)?;
    move_package_into_place(&package_root, &plugin_dir).map_err(to_string)?;
    if incoming_dir.exists() {
        fs::remove_dir_all(&incoming_dir).map_err(to_string)?;
    }

    let record = WidgetInstallRecord {
        manifest,
        source: source.to_string(),
        enabled: true,
        installed_at: now_millis().to_string(),
        built_in: false,
    };

    let mut registry = read_registry(&app)?;
    registry.retain(|item| item.manifest.id != record.manifest.id);
    registry.push(record.clone());
    write_registry(&app, &registry)?;

    Ok(record)
}

#[tauri::command]
fn uninstall_widget(app: AppHandle, widget_id: String) -> Result<(), String> {
    let mut registry = read_registry(&app)?;
    registry.retain(|item| item.manifest.id != widget_id);
    write_registry(&app, &registry)?;

    let app_dir = ensure_app_dir(&app)?;
    let plugin_dir = app_dir.join(PLUGINS_DIR).join(safe_widget_id(&widget_id));
    let data_file = app_dir
        .join(DATA_DIR)
        .join(format!("{}.json", safe_widget_id(&widget_id)));

    if plugin_dir.exists() {
        fs::remove_dir_all(plugin_dir).map_err(to_string)?;
    }
    if data_file.exists() {
        fs::remove_file(data_file).map_err(to_string)?;
    }

    Ok(())
}

#[tauri::command]
fn set_widget_enabled(app: AppHandle, widget_id: String, enabled: bool) -> Result<(), String> {
    let mut registry = read_registry(&app)?;
    let mut found = false;

    for record in &mut registry {
        if record.manifest.id == widget_id {
            record.enabled = enabled;
            found = true;
            break;
        }
    }

    if !found {
        return Err("widget is not installed".into());
    }

    write_registry(&app, &registry)
}

#[tauri::command]
fn widget_storage_get(
    app: AppHandle,
    widget_id: String,
    key: String,
) -> Result<Option<Value>, String> {
    authorize(&app, &widget_id, "storage")?;
    let data = read_widget_data(&app, &widget_id)?;
    Ok(data.get(&key).cloned())
}

#[tauri::command]
fn widget_storage_set(app: AppHandle, payload: StorageSetPayload) -> Result<(), String> {
    authorize(&app, &payload.widget_id, "storage")?;
    let mut data = read_widget_data(&app, &payload.widget_id)?;
    data.insert(payload.key, payload.value);
    write_widget_data(&app, &payload.widget_id, &data)
}

#[tauri::command]
fn widget_storage_delete(app: AppHandle, widget_id: String, key: String) -> Result<(), String> {
    authorize(&app, &widget_id, "storage")?;
    let mut data = read_widget_data(&app, &widget_id)?;
    data.remove(&key);
    write_widget_data(&app, &widget_id, &data)
}

#[tauri::command]
fn widget_settings_get(
    app: AppHandle,
    widget_id: String,
    key: String,
) -> Result<Option<Value>, String> {
    authorize(&app, &widget_id, "settings")?;
    let data = read_widget_data(&app, &widget_id)?;
    Ok(data
        .get("settings")
        .and_then(|settings| settings.get(&key))
        .cloned())
}

#[tauri::command]
fn widget_settings_set(app: AppHandle, payload: StorageSetPayload) -> Result<(), String> {
    authorize(&app, &payload.widget_id, "settings")?;
    let mut data = read_widget_data(&app, &payload.widget_id)?;
    let settings = data
        .entry("settings".to_string())
        .or_insert_with(|| json!({}));
    if let Value::Object(settings_map) = settings {
        settings_map.insert(payload.key, payload.value);
    } else {
        let mut settings_map = Map::new();
        settings_map.insert(payload.key, payload.value);
        data.insert("settings".to_string(), Value::Object(settings_map));
    }
    write_widget_data(&app, &payload.widget_id, &data)
}

#[tauri::command]
fn widget_schedule_save(app: AppHandle, widget_id: String, schedule: Value) -> Result<(), String> {
    authorize(&app, &widget_id, "schedule")?;
    let mut data = read_widget_data(&app, &widget_id)?;
    data.insert("schedule".to_string(), schedule);
    write_widget_data(&app, &widget_id, &data)
}

#[tauri::command]
async fn create_overlay_window(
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
fn set_overlay_click_through(app: AppHandle, label: String, enabled: bool) -> Result<(), String> {
    let window = app
        .get_webview_window(&label)
        .ok_or("overlay window was not found")?;
    window.set_ignore_cursor_events(enabled).map_err(to_string)
}

#[tauri::command]
fn close_overlay_window(app: AppHandle, label: String) -> Result<(), String> {
    let window = app
        .get_webview_window(&label)
        .ok_or("overlay window was not found")?;
    window.close().map_err(to_string)
}

#[tauri::command]
fn close_current_window(window: WebviewWindow) -> Result<(), String> {
    window.close().map_err(to_string)
}

#[tauri::command]
fn start_drag_current_window(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(to_string)
}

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
            setup_tray(app)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_installed_plugins,
            install_widget_from_path,
            uninstall_widget,
            set_widget_enabled,
            widget_storage_get,
            widget_storage_set,
            widget_storage_delete,
            widget_settings_get,
            widget_settings_set,
            widget_schedule_save,
            create_overlay_window,
            set_overlay_click_through,
            close_overlay_window,
            close_current_window,
            start_drag_current_window
        ])
        .run(tauri::generate_context!())
        .expect("error while running Working Kit");
}

fn setup_tray(app: &mut tauri::App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "显示 Working Kit", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;

    TrayIconBuilder::new()
        .tooltip("Working Kit")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.unminimize();
                    let _ = window.set_focus();
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .build(app)?;

    Ok(())
}

fn ensure_app_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(to_string)?;
    fs::create_dir_all(&dir).map_err(to_string)?;
    Ok(dir)
}

fn registry_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(ensure_app_dir(app)?.join(REGISTRY_FILE))
}

fn read_registry(app: &AppHandle) -> Result<Vec<WidgetInstallRecord>, String> {
    let path = registry_path(app)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let contents = fs::read_to_string(path).map_err(to_string)?;
    serde_json::from_str(&contents).map_err(to_string)
}

fn write_registry(app: &AppHandle, registry: &[WidgetInstallRecord]) -> Result<(), String> {
    let path = registry_path(app)?;
    let contents = serde_json::to_string_pretty(registry).map_err(to_string)?;
    fs::write(path, contents).map_err(to_string)
}

fn widget_data_path(app: &AppHandle, widget_id: &str) -> Result<PathBuf, String> {
    let dir = ensure_app_dir(app)?.join(DATA_DIR);
    fs::create_dir_all(&dir).map_err(to_string)?;
    Ok(dir.join(format!("{}.json", safe_widget_id(widget_id))))
}

fn read_widget_data(app: &AppHandle, widget_id: &str) -> Result<Map<String, Value>, String> {
    let path = widget_data_path(app, widget_id)?;
    if !path.exists() {
        return Ok(Map::new());
    }
    let contents = fs::read_to_string(path).map_err(to_string)?;
    serde_json::from_str(&contents).map_err(to_string)
}

fn write_widget_data(
    app: &AppHandle,
    widget_id: &str,
    data: &Map<String, Value>,
) -> Result<(), String> {
    let path = widget_data_path(app, widget_id)?;
    let contents = serde_json::to_string_pretty(data).map_err(to_string)?;
    fs::write(path, contents).map_err(to_string)
}

fn authorize(app: &AppHandle, widget_id: &str, permission: &str) -> Result<(), String> {
    if widget_id.starts_with("com.workingkit.") {
        return Ok(());
    }

    let registry = read_registry(app)?;
    let record = registry
        .iter()
        .find(|item| item.manifest.id == widget_id)
        .ok_or("widget is not installed")?;

    if !record.enabled {
        return Err("widget is disabled".into());
    }

    if !record
        .manifest
        .permissions
        .iter()
        .any(|item| item == permission)
    {
        return Err(format!(
            "widget did not request '{}' permission",
            permission
        ));
    }

    Ok(())
}

fn read_manifest(root: &Path) -> Result<WidgetManifest, String> {
    let manifest_path = root.join("manifest.json");
    let contents = fs::read_to_string(manifest_path).map_err(to_string)?;
    serde_json::from_str(&contents).map_err(to_string)
}

fn resolve_package_root(incoming_dir: &Path) -> Result<PathBuf, String> {
    if incoming_dir.join("manifest.json").exists() {
        return Ok(incoming_dir.to_path_buf());
    }

    let children = fs::read_dir(incoming_dir)
        .map_err(to_string)?
        .filter_map(Result::ok)
        .filter(|entry| entry.path().is_dir())
        .collect::<Vec<_>>();

    if children.len() == 1 && children[0].path().join("manifest.json").exists() {
        return Ok(children[0].path());
    }

    Err("widget package must contain manifest.json at its root".into())
}

fn validate_manifest(manifest: &WidgetManifest) -> Result<(), String> {
    if !is_valid_widget_id(&manifest.id) {
        return Err("manifest id must be lowercase dns-like text".into());
    }
    if manifest.name.trim().is_empty() || manifest.version.trim().is_empty() {
        return Err("manifest name and version are required".into());
    }
    if manifest.entry.starts_with('/') || manifest.entry.contains("..") {
        return Err("manifest entry must stay inside the widget package".into());
    }
    if manifest.permissions.is_empty() {
        return Err("manifest must request at least one permission".into());
    }
    for permission in &manifest.permissions {
        if !ALLOWED_PERMISSIONS.contains(&permission.as_str()) {
            return Err(format!("unsupported permission: {}", permission));
        }
    }
    if manifest.default_window.width <= 0.0 || manifest.default_window.height <= 0.0 {
        return Err("default window size must be positive".into());
    }
    Ok(())
}

fn is_valid_widget_id(id: &str) -> bool {
    let bytes = id.as_bytes();
    if bytes.len() < 3 || bytes.len() > 64 {
        return false;
    }
    bytes.iter().all(|byte| {
        byte.is_ascii_lowercase() || byte.is_ascii_digit() || *byte == b'.' || *byte == b'-'
    }) && bytes.first().is_some_and(u8::is_ascii_alphanumeric)
        && bytes.last().is_some_and(u8::is_ascii_alphanumeric)
}

fn safe_widget_id(id: &str) -> String {
    id.chars()
        .map(|ch| {
            if ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '.' || ch == '-' {
                ch
            } else {
                '-'
            }
        })
        .collect()
}

fn safe_window_label(label: &str) -> String {
    let cleaned: String = label
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '.' || ch == '-' || ch == '_' {
                ch.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();

    let cleaned = cleaned.trim_matches('-');
    if cleaned.is_empty() {
        "window".to_string()
    } else {
        cleaned.to_string()
    }
}

fn copy_dir_all(source: &Path, destination: &Path) -> io::Result<()> {
    fs::create_dir_all(destination)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let path = entry.path();
        let target = destination.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir_all(&path, &target)?;
        } else {
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(&path, &target)?;
        }
    }
    Ok(())
}

fn move_package_into_place(source: &Path, destination: &Path) -> io::Result<()> {
    if fs::rename(source, destination).is_ok() {
        return Ok(());
    }
    copy_dir_all(source, destination)?;
    fs::remove_dir_all(source)
}

fn extract_zip(source: &Path, destination: &Path) -> Result<(), String> {
    let file = File::open(source).map_err(to_string)?;
    let mut archive = zip::ZipArchive::new(file).map_err(to_string)?;

    for index in 0..archive.len() {
        let mut file = archive.by_index(index).map_err(to_string)?;
        let enclosed_name = file
            .enclosed_name()
            .ok_or("zip entry escapes destination")?;
        let out_path = destination.join(enclosed_name);

        if file.name().ends_with('/') {
            fs::create_dir_all(&out_path).map_err(to_string)?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(to_string)?;
            }
            let mut outfile = File::create(&out_path).map_err(to_string)?;
            io::copy(&mut file, &mut outfile).map_err(to_string)?;
        }
    }

    Ok(())
}

fn now_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
}

fn to_string(error: impl std::fmt::Display) -> String {
    error.to_string()
}
