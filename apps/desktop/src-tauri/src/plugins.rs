use std::{
    fs,
    fs::File,
    io,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::AppHandle;

use crate::{
    ids::safe_widget_id,
    models::{WidgetEntryDocument, WidgetInstallRecord, WidgetManifest},
    storage::{ensure_app_dir, read_registry, write_registry},
};

const PLUGINS_DIR: &str = "plugins";
const DATA_DIR: &str = "widget-data";
const ALLOWED_PERMISSIONS: &[&str] =
    &["storage", "schedule", "overlay", "notification", "settings"];
const ALLOWED_CONTRIBUTION_SLOTS: &[&str] = &[
    "background",
    "dashboard.hero",
    "dashboard.card",
    "overlay.route",
    "settings.section",
    "nav.tab",
    "widget.action",
];
const ALLOWED_SURFACE_RENDERERS: &[&str] = &["iframe", "module", "react-module"];

#[tauri::command]
pub(crate) fn list_installed_plugins(app: AppHandle) -> Result<Vec<WidgetInstallRecord>, String> {
    read_registry(&app)
}

#[tauri::command]
pub(crate) fn install_widget_from_path(
    app: AppHandle,
    path: String,
) -> Result<WidgetInstallRecord, String> {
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
pub(crate) fn uninstall_widget(app: AppHandle, widget_id: String) -> Result<(), String> {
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
pub(crate) fn set_widget_enabled(
    app: AppHandle,
    widget_id: String,
    enabled: bool,
) -> Result<(), String> {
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
pub(crate) fn read_widget_entry(
    app: AppHandle,
    widget_id: String,
    surface: Option<String>,
) -> Result<WidgetEntryDocument, String> {
    let registry = read_registry(&app)?;
    let record = registry
        .iter()
        .find(|item| item.manifest.id == widget_id)
        .ok_or("widget is not installed")?;

    if !record.enabled {
        return Err("widget is disabled".into());
    }
    if record.built_in {
        return Err("built-in widgets are rendered by bundled modules".into());
    }
    let entry = resolve_surface_entry(&record.manifest, surface.as_deref())?;
    if entry.starts_with('/') || entry.contains("..") {
        return Err("manifest entry must stay inside the widget package".into());
    }

    let app_dir = ensure_app_dir(&app)?;
    let plugin_dir = app_dir.join(PLUGINS_DIR).join(safe_widget_id(&widget_id));
    let entry_path = plugin_dir.join(entry);
    let plugin_root = fs::canonicalize(&plugin_dir).map_err(to_string)?;
    let entry_path = fs::canonicalize(&entry_path).map_err(to_string)?;

    if !entry_path.starts_with(&plugin_root) {
        return Err("widget entry escapes package directory".into());
    }

    let base_path = entry_path
        .parent()
        .ok_or("widget entry has no parent directory")?
        .to_string_lossy()
        .to_string();
    let html = fs::read_to_string(entry_path).map_err(to_string)?;

    Ok(WidgetEntryDocument { html, base_path })
}

pub(crate) fn authorize(app: &AppHandle, widget_id: &str, permission: &str) -> Result<(), String> {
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
    for (surface_id, surface) in &manifest.surfaces {
        if !is_valid_surface_id(surface_id) {
            return Err(format!("surface id is invalid: {}", surface_id));
        }
        if surface.entry.starts_with('/') || surface.entry.contains("..") {
            return Err("surface entry must stay inside the widget package".into());
        }
        if let Some(renderer) = &surface.renderer {
            if !ALLOWED_SURFACE_RENDERERS.contains(&renderer.as_str()) {
                return Err(format!("unsupported surface renderer: {}", renderer));
            }
        }
        if let Some(window) = &surface.window {
            validate_window(window)?;
        }
    }
    for contribution in &manifest.contributions {
        if contribution.id.trim().is_empty()
            || contribution.label.trim().is_empty()
            || contribution.surface.trim().is_empty()
        {
            return Err("contribution id, label, and surface are required".into());
        }
        if !ALLOWED_CONTRIBUTION_SLOTS.contains(&contribution.slot.as_str()) {
            return Err(format!("unsupported contribution slot: {}", contribution.slot));
        }
        if contribution.surface.starts_with('/') || contribution.surface.contains("..") {
            return Err("contribution surface must stay inside the widget package".into());
        }
    }
    validate_window(&manifest.default_window)?;
    Ok(())
}

fn validate_window(window: &crate::models::WidgetWindowDefaults) -> Result<(), String> {
    if window.width <= 0.0 || window.height <= 0.0 {
        return Err("default window size must be positive".into());
    }
    Ok(())
}

fn resolve_surface_entry(manifest: &WidgetManifest, surface: Option<&str>) -> Result<String, String> {
    let surface = surface.unwrap_or("main");
    if let Some(surface_manifest) = manifest.surfaces.get(surface) {
        return Ok(surface_manifest.entry.clone());
    }
    if surface == "main" || surface == "entry" {
        return Ok(manifest.entry.clone());
    }
    Err(format!("widget surface was not found: {}", surface))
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

fn is_valid_surface_id(id: &str) -> bool {
    let bytes = id.as_bytes();
    if bytes.is_empty() || bytes.len() > 64 {
        return false;
    }
    bytes.iter().all(|byte| {
        byte.is_ascii_lowercase() || byte.is_ascii_digit() || *byte == b'.' || *byte == b'-'
    }) && bytes.first().is_some_and(u8::is_ascii_alphanumeric)
        && bytes.last().is_some_and(u8::is_ascii_alphanumeric)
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
