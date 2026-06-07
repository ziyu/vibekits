use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WidgetManifest {
    #[serde(default)]
    pub(crate) schema_version: Option<u32>,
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
    #[serde(default)]
    pub(crate) surfaces: HashMap<String, WidgetSurfaceManifest>,
    #[serde(default)]
    pub(crate) contributions: Vec<WidgetContributionManifest>,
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
pub(crate) struct WidgetSurfaceManifest {
    pub(crate) entry: String,
    #[serde(default)]
    pub(crate) renderer: Option<String>,
    #[serde(default)]
    pub(crate) window: Option<WidgetWindowDefaults>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WidgetContributionManifest {
    pub(crate) id: String,
    pub(crate) slot: String,
    pub(crate) label: String,
    pub(crate) surface: String,
    #[serde(default)]
    pub(crate) icon: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WidgetInstallRecord {
    pub(crate) manifest: WidgetManifest,
    pub(crate) source: String,
    pub(crate) enabled: bool,
    pub(crate) installed_at: String,
    #[serde(default)]
    pub(crate) package_hash: Option<String>,
    #[serde(default)]
    pub(crate) source_path: Option<String>,
    #[serde(default)]
    pub(crate) preinstalled: Option<PreinstalledWidgetMetadata>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PreinstalledWidgetMetadata {
    pub(crate) bundle_id: String,
    pub(crate) bundled_version: String,
    pub(crate) resource_path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct StorageSetPayload {
    pub(crate) widget_id: String,
    pub(crate) key: String,
    pub(crate) value: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WidgetEntryDocument {
    pub(crate) html: String,
    pub(crate) base_path: String,
}
