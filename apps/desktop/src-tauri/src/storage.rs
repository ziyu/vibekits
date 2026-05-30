use serde_json::{Map, Value};
use std::{fs, path::PathBuf};
use tauri::{AppHandle, Manager};

use crate::{ids::safe_widget_id, models::WidgetInstallRecord};

const REGISTRY_FILE: &str = "installed_widgets.json";
const DATA_DIR: &str = "widget-data";

pub(crate) fn ensure_app_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(to_string)?;
    fs::create_dir_all(&dir).map_err(to_string)?;
    Ok(dir)
}

pub(crate) fn read_registry(app: &AppHandle) -> Result<Vec<WidgetInstallRecord>, String> {
    let path = registry_path(app)?;
    if !path.exists() {
        return Ok(Vec::new());
    }
    let contents = fs::read_to_string(path).map_err(to_string)?;
    serde_json::from_str(&contents).map_err(to_string)
}

pub(crate) fn write_registry(
    app: &AppHandle,
    registry: &[WidgetInstallRecord],
) -> Result<(), String> {
    let path = registry_path(app)?;
    let contents = serde_json::to_string_pretty(registry).map_err(to_string)?;
    fs::write(path, contents).map_err(to_string)
}

pub(crate) fn read_widget_data(
    app: &AppHandle,
    widget_id: &str,
) -> Result<Map<String, Value>, String> {
    let path = widget_data_path(app, widget_id)?;
    if !path.exists() {
        return Ok(Map::new());
    }
    let contents = fs::read_to_string(path).map_err(to_string)?;
    serde_json::from_str(&contents).map_err(to_string)
}

pub(crate) fn write_widget_data(
    app: &AppHandle,
    widget_id: &str,
    data: &Map<String, Value>,
) -> Result<(), String> {
    let path = widget_data_path(app, widget_id)?;
    let contents = serde_json::to_string_pretty(data).map_err(to_string)?;
    fs::write(path, contents).map_err(to_string)
}

fn registry_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(ensure_app_dir(app)?.join(REGISTRY_FILE))
}

fn widget_data_path(app: &AppHandle, widget_id: &str) -> Result<PathBuf, String> {
    let dir = ensure_app_dir(app)?.join(DATA_DIR);
    fs::create_dir_all(&dir).map_err(to_string)?;
    Ok(dir.join(format!("{}.json", safe_widget_id(widget_id))))
}

fn to_string(error: impl std::fmt::Display) -> String {
    error.to_string()
}
