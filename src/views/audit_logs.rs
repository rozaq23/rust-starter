use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::models::audit_logs;

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct AuditLogResponse {
    pub id: String,
    pub at: String,
    pub actor_email: Option<String>,
    pub action: String,
    pub action_label: String,
    pub target: Option<String>,
    #[ts(type = "Record<string, unknown> | null")]
    pub details: Option<Value>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
}

impl From<audit_logs::Model> for AuditLogResponse {
    fn from(log: audit_logs::Model) -> Self {
        Self {
            id: log.pid.to_string(),
            at: log.created_at.to_rfc3339(),
            action_label: audit_logs::action_label(&log.action).to_string(),
            actor_email: log.actor_email,
            action: log.action,
            target: log.target,
            details: log.details,
            ip_address: log.ip_address,
            user_agent: log.user_agent,
        }
    }
}

/// An action the log can be filtered by.
#[derive(Debug, Serialize, Deserialize, TS)]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct AuditAction {
    pub key: String,
    pub label: String,
}

impl AuditAction {
    #[must_use]
    pub fn all() -> Vec<Self> {
        audit_logs::ACTIONS
            .iter()
            .map(|(key, label)| Self {
                key: (*key).to_string(),
                label: (*label).to_string(),
            })
            .collect()
    }
}
