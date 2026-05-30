use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WidgetManifest {
    pub(crate) id: String,
    pub(crate) name: String,
    pub(crate) version: String,
    pub(crate) description: String,
    pub(crate) author: String,
    pub(crate) entry: String,
    pub(crate) icon: String,
    pub(crate) permissions: Vec<String>,
    pub(crate) default_window: WidgetWindowDefaults,
    pub(crate) settings_schema: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WidgetWindowDefaults {
    pub(crate) kind: String,
    pub(crate) width: f64,
    pub(crate) height: f64,
    pub(crate) position: String,
    pub(crate) transparent: bool,
    pub(crate) click_through: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WidgetInstallRecord {
    pub(crate) manifest: WidgetManifest,
    pub(crate) source: String,
    pub(crate) enabled: bool,
    pub(crate) installed_at: String,
    pub(crate) built_in: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageSetPayload {
    pub(crate) widget_id: String,
    pub(crate) key: String,
    pub(crate) value: Value,
}
