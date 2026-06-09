use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::{
    collections::HashSet,
    fs,
    fs::File,
    io::{self, Read},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{path::BaseDirectory, AppHandle, Manager};

use crate::{
    ids::safe_widget_id,
    models::{
        PreinstalledWidgetMetadata, WidgetEntryDocument, WidgetInstallRecord, WidgetManifest,
    },
    storage::{ensure_app_dir, read_registry, write_registry},
};

const PLUGINS_DIR: &str = "plugins";
const DATA_DIR: &str = "widget-data";
const PREINSTALLED_SOURCE: &str = "preinstalled-zip";
const PREINSTALLED_CATALOG: &str = "widget-catalog.json";
const ALLOWED_PERMISSIONS: &[&str] = &[
    "storage",
    "schedule",
    "overlay",
    "window",
    "notification",
    "settings",
];
const ALLOWED_CONTRIBUTION_SLOTS: &[&str] = &[
    "background",
    "dashboard.hero",
    "dashboard.card",
    "overlay.route",
    "settings.section",
    "nav.tab",
    "widget.action",
];
const ALLOWED_SURFACE_RENDERERS: &[&str] = &["iframe", "module"];

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PreinstalledWidgetCatalog {
    widgets: Vec<PreinstalledWidgetCatalogEntry>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PreinstalledWidgetCatalogEntry {
    id: String,
    version: String,
    file_name: String,
    sha256: String,
}

#[tauri::command]
pub(crate) fn list_installed_plugins(app: AppHandle) -> Result<Vec<WidgetInstallRecord>, String> {
    read_registry(&app)
}

#[tauri::command]
pub(crate) fn sync_preinstalled_widgets(
    app: AppHandle,
) -> Result<Vec<WidgetInstallRecord>, String> {
    sync_preinstalled_widgets_inner(&app)
}

pub(crate) fn sync_preinstalled_widgets_inner(
    app: &AppHandle,
) -> Result<Vec<WidgetInstallRecord>, String> {
    let Some(resource_dir) = resolve_preinstalled_widgets_dir(app) else {
        return read_registry(app);
    };
    let catalog_path = resource_dir.join(PREINSTALLED_CATALOG);
    if !catalog_path.exists() {
        return read_registry(app);
    }

    let catalog: PreinstalledWidgetCatalog =
        serde_json::from_str(&fs::read_to_string(catalog_path).map_err(to_string)?)
            .map_err(to_string)?;
    let mut registry = read_registry(app)?;
    let bundled_ids = catalog
        .widgets
        .iter()
        .map(|entry| entry.id.clone())
        .collect::<HashSet<_>>();

    for entry in catalog.widgets {
        let zip_path = resource_dir.join(&entry.file_name);
        if !zip_path.exists() {
            return Err(format!(
                "preinstalled widget zip is missing: {}",
                entry.file_name
            ));
        }

        let package_hash = sha256_file(&zip_path)?;
        if !entry.sha256.is_empty() && entry.sha256 != package_hash {
            return Err(format!(
                "preinstalled widget hash mismatch: {}",
                entry.file_name
            ));
        }

        sync_preinstalled_widget(app, &mut registry, &entry, &zip_path, &package_hash)?;
    }

    remove_retired_preinstalled_widgets(app, &mut registry, &bundled_ids)?;
    write_registry(app, &registry)?;
    Ok(registry)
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

    let source = if source_path.is_dir() {
        "local-folder"
    } else if source_path.extension().and_then(|ext| ext.to_str()) == Some("zip") {
        "local-zip"
    } else {
        return Err("widget package must be a folder or .zip file".into());
    };

    let package_hash = if source == "local-zip" {
        Some(sha256_file(&source_path)?)
    } else {
        None
    };
    let record = install_widget_package(
        &app,
        &source_path,
        source,
        true,
        package_hash,
        Some(source_path.to_string_lossy().to_string()),
        None,
    )?;

    let mut registry = read_registry(&app)?;
    registry.retain(|item| item.manifest.id != record.manifest.id);
    registry.push(record.clone());
    write_registry(&app, &registry)?;

    Ok(record)
}

#[tauri::command]
pub(crate) fn reload_widget_from_source(
    app: AppHandle,
    widget_id: String,
) -> Result<WidgetInstallRecord, String> {
    let registry = read_registry(&app)?;
    let existing = registry
        .iter()
        .find(|item| item.manifest.id == widget_id)
        .cloned()
        .ok_or("widget is not installed")?;

    if existing.source == PREINSTALLED_SOURCE {
        return Err("preinstalled widgets are reloaded by bundled catalog sync".into());
    }

    let source_path = existing
        .source_path
        .as_ref()
        .ok_or("widget install record does not have a source path")?;
    let source_path = PathBuf::from(source_path);
    if !source_path.exists() {
        return Err("widget source path no longer exists".into());
    }

    let package_hash = if existing.source == "local-zip" {
        Some(sha256_file(&source_path)?)
    } else {
        None
    };

    let record = install_widget_package(
        &app,
        &source_path,
        &existing.source,
        existing.enabled,
        package_hash,
        Some(source_path.to_string_lossy().to_string()),
        None,
    )?;

    let mut registry = read_registry(&app)?;
    registry.retain(|item| item.manifest.id != record.manifest.id);
    registry.push(record.clone());
    write_registry(&app, &registry)?;

    Ok(record)
}

#[tauri::command]
pub(crate) fn uninstall_widget(app: AppHandle, widget_id: String) -> Result<(), String> {
    let mut registry = read_registry(&app)?;
    if registry
        .iter()
        .any(|item| item.manifest.id == widget_id && item.source == PREINSTALLED_SOURCE)
    {
        return Err("preinstalled widgets can be disabled but not uninstalled".into());
    }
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
    let app_dir = ensure_app_dir(&app)?;
    read_widget_entry_from_app_dir(&app_dir, &registry, &widget_id, surface.as_deref())
}

fn read_widget_entry_from_app_dir(
    app_dir: &Path,
    registry: &[WidgetInstallRecord],
    widget_id: &str,
    surface: Option<&str>,
) -> Result<WidgetEntryDocument, String> {
    let record = registry
        .iter()
        .find(|item| item.manifest.id == widget_id)
        .ok_or("widget is not installed")?;

    if !record.enabled {
        return Err("widget is disabled".into());
    }
    let entry = resolve_surface_entry(&record.manifest, surface)?;
    if entry.starts_with('/') || entry.contains("..") {
        return Err("manifest entry must stay inside the widget package".into());
    }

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

fn sync_preinstalled_widget(
    app: &AppHandle,
    registry: &mut Vec<WidgetInstallRecord>,
    catalog_entry: &PreinstalledWidgetCatalogEntry,
    zip_path: &Path,
    package_hash: &str,
) -> Result<(), String> {
    let existing_index = registry
        .iter()
        .position(|item| item.manifest.id == catalog_entry.id);
    let existing = existing_index.and_then(|index| registry.get(index).cloned());

    if let Some(record) = &existing {
        if record.source != PREINSTALLED_SOURCE {
            return Ok(());
        }
        let app_dir = ensure_app_dir(app)?;
        let plugin_dir = app_dir
            .join(PLUGINS_DIR)
            .join(safe_widget_id(&record.manifest.id));
        if record.package_hash.as_deref() == Some(package_hash) && plugin_dir.exists() {
            return Ok(());
        }
    }

    let enabled = existing
        .as_ref()
        .map(|record| record.enabled)
        .unwrap_or(true);
    let preinstalled = Some(PreinstalledWidgetMetadata {
        bundle_id: catalog_entry.id.clone(),
        bundled_version: catalog_entry.version.clone(),
        resource_path: zip_path.to_string_lossy().to_string(),
    });
    let record = install_widget_package(
        app,
        zip_path,
        PREINSTALLED_SOURCE,
        enabled,
        Some(package_hash.to_string()),
        None,
        preinstalled,
    )?;
    if record.manifest.id != catalog_entry.id {
        return Err(format!(
            "preinstalled widget catalog id does not match manifest: {}",
            catalog_entry.id
        ));
    }
    if record.manifest.version != catalog_entry.version {
        return Err(format!(
            "preinstalled widget catalog version does not match manifest: {}",
            catalog_entry.id
        ));
    }

    registry.retain(|item| item.manifest.id != record.manifest.id);
    registry.push(record);
    Ok(())
}

fn remove_retired_preinstalled_widgets(
    app: &AppHandle,
    registry: &mut Vec<WidgetInstallRecord>,
    bundled_ids: &HashSet<String>,
) -> Result<(), String> {
    let app_dir = ensure_app_dir(app)?;
    remove_retired_preinstalled_widgets_from_app_dir(&app_dir, registry, bundled_ids)
}

fn remove_retired_preinstalled_widgets_from_app_dir(
    app_dir: &Path,
    registry: &mut Vec<WidgetInstallRecord>,
    bundled_ids: &HashSet<String>,
) -> Result<(), String> {
    let retired_ids = registry
        .iter()
        .filter(|item| item.source == PREINSTALLED_SOURCE)
        .filter(|item| !bundled_ids.contains(&item.manifest.id))
        .map(|item| item.manifest.id.clone())
        .collect::<Vec<_>>();

    for widget_id in &retired_ids {
        let plugin_dir = app_dir.join(PLUGINS_DIR).join(safe_widget_id(widget_id));
        if plugin_dir.exists() {
            fs::remove_dir_all(plugin_dir).map_err(to_string)?;
        }
    }

    registry.retain(|item| {
        item.source != PREINSTALLED_SOURCE || bundled_ids.contains(&item.manifest.id)
    });
    Ok(())
}

fn install_widget_package(
    app: &AppHandle,
    source_path: &Path,
    source: &str,
    enabled: bool,
    package_hash: Option<String>,
    source_location: Option<String>,
    preinstalled: Option<PreinstalledWidgetMetadata>,
) -> Result<WidgetInstallRecord, String> {
    let app_dir = ensure_app_dir(app)?;
    install_widget_package_into_app_dir(
        &app_dir,
        source_path,
        source,
        enabled,
        package_hash,
        source_location,
        preinstalled,
    )
}

fn install_widget_package_into_app_dir(
    app_dir: &Path,
    source_path: &Path,
    source: &str,
    enabled: bool,
    package_hash: Option<String>,
    source_location: Option<String>,
    preinstalled: Option<PreinstalledWidgetMetadata>,
) -> Result<WidgetInstallRecord, String> {
    let incoming_dir = app_dir
        .join(".incoming")
        .join(format!("widget-{}", now_millis()));
    fs::create_dir_all(&incoming_dir).map_err(to_string)?;

    if source_path.is_dir() {
        copy_dir_all(source_path, &incoming_dir).map_err(to_string)?;
    } else {
        extract_zip(source_path, &incoming_dir)?;
    }

    let package_root = resolve_package_root(&incoming_dir)?;
    let manifest = read_manifest(&package_root)?;
    validate_manifest(&manifest, &package_root)?;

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

    Ok(WidgetInstallRecord {
        manifest,
        source: source.to_string(),
        enabled,
        installed_at: now_millis().to_string(),
        package_hash,
        source_path: source_location,
        preinstalled,
    })
}

fn resolve_preinstalled_widgets_dir(app: &AppHandle) -> Option<PathBuf> {
    let candidates: [Option<PathBuf>; 3] = [
        app.path()
            .resolve("resources/widgets", BaseDirectory::Resource)
            .ok(),
        app.path().resolve("widgets", BaseDirectory::Resource).ok(),
        Some(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/widgets")),
    ];

    for path in candidates.into_iter().flatten() {
        if path.join(PREINSTALLED_CATALOG).exists() {
            return Some(path);
        }
    }
    None
}

fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(to_string)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0_u8; 8192];

    loop {
        let bytes_read = file.read(&mut buffer).map_err(to_string)?;
        if bytes_read == 0 {
            break;
        }
        hasher.update(&buffer[..bytes_read]);
    }

    Ok(format!("{:x}", hasher.finalize()))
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

fn validate_manifest(manifest: &WidgetManifest, package_root: &Path) -> Result<(), String> {
    if !is_valid_widget_id(&manifest.id) {
        return Err("manifest id must be lowercase dns-like text".into());
    }
    if manifest.name.trim().is_empty() || manifest.version.trim().is_empty() {
        return Err("manifest name and version are required".into());
    }
    if manifest.entry.starts_with('/') || manifest.entry.contains("..") {
        return Err("manifest entry must stay inside the widget package".into());
    }
    validate_entry_file(package_root, &manifest.entry)?;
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
        validate_entry_file(package_root, &surface.entry)?;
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
            return Err(format!(
                "unsupported contribution slot: {}",
                contribution.slot
            ));
        }
        if contribution.surface.starts_with('/') || contribution.surface.contains("..") {
            return Err("contribution surface must stay inside the widget package".into());
        }
        if contribution.surface != "main"
            && contribution.surface != "entry"
            && !manifest.surfaces.contains_key(&contribution.surface)
        {
            return Err(format!(
                "contribution references an unknown surface: {} -> {}",
                contribution.id, contribution.surface
            ));
        }
    }
    validate_window(&manifest.default_window)?;
    Ok(())
}

fn validate_entry_file(package_root: &Path, entry: &str) -> Result<(), String> {
    let entry_path = package_root.join(entry);
    if !entry_path.exists() {
        return Err(format!("declared entry does not exist: {}", entry));
    }
    if !entry_path.is_file() {
        return Err(format!("declared entry is not a file: {}", entry));
    }
    Ok(())
}

fn validate_window(window: &crate::models::WidgetWindowDefaults) -> Result<(), String> {
    if window.width <= 0.0 || window.height <= 0.0 {
        return Err("default window size must be positive".into());
    }
    Ok(())
}

fn resolve_surface_entry(
    manifest: &WidgetManifest,
    surface: Option<&str>,
) -> Result<String, String> {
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

#[cfg(test)]
mod tests {
    use std::{
        collections::{HashMap, HashSet},
        fs,
        fs::File,
        io::Write,
        path::PathBuf,
    };

    use serde_json::json;
    use zip::{write::SimpleFileOptions, ZipWriter};

    use super::*;
    use crate::models::{WidgetContributionManifest, WidgetSurfaceManifest, WidgetWindowDefaults};

    #[test]
    fn validate_manifest_accepts_declared_entries() {
        let root = test_package_root("valid");
        fs::write(root.join("module.js"), "export function mount() {}\n").unwrap();
        fs::write(root.join("settings.js"), "export function mount() {}\n").unwrap();

        let mut manifest = valid_manifest();
        manifest.surfaces.insert(
            "settings".into(),
            WidgetSurfaceManifest {
                entry: "settings.js".into(),
                renderer: Some("module".into()),
                window: None,
            },
        );
        manifest.contributions.push(WidgetContributionManifest {
            id: "settings".into(),
            slot: "settings.section".into(),
            label: "Settings".into(),
            surface: "settings".into(),
            icon: None,
        });

        assert!(validate_manifest(&manifest, &root).is_ok());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn validate_manifest_rejects_missing_entries() {
        let root = test_package_root("missing-entry");
        let error = validate_manifest(&valid_manifest(), &root).unwrap_err();

        assert_eq!(error, "declared entry does not exist: module.js");
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn validate_manifest_rejects_unknown_contribution_surfaces() {
        let root = test_package_root("unknown-surface");
        fs::write(root.join("module.js"), "export function mount() {}\n").unwrap();

        let mut manifest = valid_manifest();
        manifest.contributions.push(WidgetContributionManifest {
            id: "bad".into(),
            slot: "dashboard.card".into(),
            label: "Bad".into(),
            surface: "missing".into(),
            icon: None,
        });

        let error = validate_manifest(&manifest, &root).unwrap_err();
        assert_eq!(
            error,
            "contribution references an unknown surface: bad -> missing"
        );
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn install_zip_into_app_dir_and_read_entry() {
        let app_dir = test_package_root("app-data");
        let zip_path = app_dir.join("skill-widget.zip");
        write_widget_zip(&zip_path);

        let record = install_widget_package_into_app_dir(
            &app_dir,
            &zip_path,
            "local-zip",
            true,
            Some("test-hash".into()),
            Some(zip_path.to_string_lossy().to_string()),
            None,
        )
        .unwrap();
        let registry = vec![record.clone()];

        assert_eq!(record.manifest.id, "com.example.native-test");
        assert_eq!(record.source, "local-zip");
        assert_eq!(
            record.source_path.as_deref(),
            Some(zip_path.to_string_lossy().as_ref())
        );
        assert!(app_dir
            .join(PLUGINS_DIR)
            .join("com.example.native-test")
            .join("module.js")
            .exists());

        let entry = read_widget_entry_from_app_dir(
            &app_dir,
            &registry,
            "com.example.native-test",
            Some("main"),
        )
        .unwrap();

        assert!(entry.html.contains("export function mount"));
        let _ = fs::remove_dir_all(app_dir);
    }

    #[test]
    fn install_external_zip_from_env_when_provided() {
        let Ok(zip_path) = std::env::var("VIBEKITS_INSTALL_ZIP_UNDER_TEST") else {
            return;
        };
        let zip_path = PathBuf::from(zip_path);
        let app_dir = test_package_root("external-app-data");

        let record = install_widget_package_into_app_dir(
            &app_dir,
            &zip_path,
            "local-zip",
            true,
            Some("external-test-hash".into()),
            Some(zip_path.to_string_lossy().to_string()),
            None,
        )
        .unwrap();
        let registry = vec![record.clone()];
        let entry =
            read_widget_entry_from_app_dir(&app_dir, &registry, &record.manifest.id, Some("main"))
                .unwrap();

        assert!(!entry.html.trim().is_empty());
        let _ = fs::remove_dir_all(app_dir);
    }

    #[test]
    fn remove_retired_preinstalled_widgets_removes_package_but_preserves_data() {
        let app_dir = test_package_root("retired-preinstalled");
        let retired_id = "com.vibekits.hydration";
        let active_id = "com.vibekits.reminders";
        let retired_plugin_dir = app_dir.join(PLUGINS_DIR).join(retired_id);
        let active_plugin_dir = app_dir.join(PLUGINS_DIR).join(active_id);
        let retired_data_file = app_dir
            .join(DATA_DIR)
            .join(format!("{}.json", safe_widget_id(retired_id)));

        fs::create_dir_all(&retired_plugin_dir).unwrap();
        fs::create_dir_all(&active_plugin_dir).unwrap();
        fs::create_dir_all(retired_data_file.parent().unwrap()).unwrap();
        fs::write(
            retired_plugin_dir.join("module.js"),
            "export function mount() {}\n",
        )
        .unwrap();
        fs::write(
            active_plugin_dir.join("module.js"),
            "export function mount() {}\n",
        )
        .unwrap();
        fs::write(&retired_data_file, "{\"intervalMinutes\":50}\n").unwrap();

        let mut retired_manifest = valid_manifest();
        retired_manifest.id = retired_id.into();
        let mut active_manifest = valid_manifest();
        active_manifest.id = active_id.into();
        let mut registry = vec![
            WidgetInstallRecord {
                manifest: retired_manifest,
                source: PREINSTALLED_SOURCE.into(),
                enabled: true,
                installed_at: "1".into(),
                package_hash: Some("old".into()),
                source_path: None,
                preinstalled: None,
            },
            WidgetInstallRecord {
                manifest: active_manifest,
                source: PREINSTALLED_SOURCE.into(),
                enabled: true,
                installed_at: "1".into(),
                package_hash: Some("current".into()),
                source_path: None,
                preinstalled: None,
            },
        ];
        let bundled_ids = HashSet::from([active_id.to_string()]);

        remove_retired_preinstalled_widgets_from_app_dir(&app_dir, &mut registry, &bundled_ids)
            .unwrap();

        assert_eq!(registry.len(), 1);
        assert_eq!(registry[0].manifest.id, active_id);
        assert!(!retired_plugin_dir.exists());
        assert!(active_plugin_dir.exists());
        assert!(retired_data_file.exists());
        let _ = fs::remove_dir_all(app_dir);
    }

    fn valid_manifest() -> WidgetManifest {
        WidgetManifest {
            schema_version: Some(1),
            id: "com.example.native-test".into(),
            name: "Native Test".into(),
            version: "1.0.0".into(),
            description: "Native installer test widget.".into(),
            author: "VibeKits Tests".into(),
            entry: "module.js".into(),
            icon: "sparkles".into(),
            permissions: vec!["storage".into(), "overlay".into()],
            default_window: WidgetWindowDefaults {
                kind: "overlay".into(),
                width: 320.0,
                height: 180.0,
                position: "bottom-right".into(),
                transparent: true,
                click_through: false,
            },
            settings_schema: json!({}),
            surfaces: HashMap::new(),
            contributions: Vec::new(),
        }
    }

    fn test_package_root(name: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("vibekits-{name}-{}", now_millis()));
        fs::create_dir_all(&root).unwrap();
        root
    }

    fn write_widget_zip(path: &Path) {
        let file = File::create(path).unwrap();
        let mut zip = ZipWriter::new(file);
        let options = SimpleFileOptions::default();
        let manifest = serde_json::to_string(&valid_manifest()).unwrap();

        zip.start_file("skill-widget/manifest.json", options)
            .unwrap();
        zip.write_all(manifest.as_bytes()).unwrap();
        zip.start_file("skill-widget/module.js", options).unwrap();
        zip.write_all(b"export function mount() {}\n").unwrap();
        zip.finish().unwrap();
    }
}
