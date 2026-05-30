use serde_json::{json, Map, Value};
use tauri::AppHandle;

use crate::{
    models::StorageSetPayload,
    plugins::authorize,
    storage::{read_widget_data, write_widget_data},
};

#[tauri::command]
pub(crate) fn widget_storage_get(
    app: AppHandle,
    widget_id: String,
    key: String,
) -> Result<Option<Value>, String> {
    authorize(&app, &widget_id, "storage")?;
    let data = read_widget_data(&app, &widget_id)?;
    Ok(data.get(&key).cloned())
}

#[tauri::command]
pub(crate) fn widget_storage_set(app: AppHandle, payload: StorageSetPayload) -> Result<(), String> {
    authorize(&app, &payload.widget_id, "storage")?;
    let mut data = read_widget_data(&app, &payload.widget_id)?;
    data.insert(payload.key, payload.value);
    write_widget_data(&app, &payload.widget_id, &data)
}

#[tauri::command]
pub(crate) fn widget_storage_delete(
    app: AppHandle,
    widget_id: String,
    key: String,
) -> Result<(), String> {
    authorize(&app, &widget_id, "storage")?;
    let mut data = read_widget_data(&app, &widget_id)?;
    data.remove(&key);
    write_widget_data(&app, &widget_id, &data)
}

#[tauri::command]
pub(crate) fn widget_settings_get(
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
pub(crate) fn widget_settings_set(
    app: AppHandle,
    payload: StorageSetPayload,
) -> Result<(), String> {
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
pub(crate) fn widget_schedule_save(
    app: AppHandle,
    widget_id: String,
    schedule: Value,
) -> Result<(), String> {
    authorize(&app, &widget_id, "schedule")?;
    let mut data = read_widget_data(&app, &widget_id)?;
    data.insert("schedule".to_string(), schedule);
    write_widget_data(&app, &widget_id, &data)
}
