//! Responses of `/api/internal/notify` (Notifikasi pages). Secrets never appear here: a sender
//! only says whether it has one.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::models::{
    notification_addresses, notification_deliveries, notification_senders,
    notifications::{Kind, EVENTS},
};

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct SenderResponse {
    pub id: String,
    pub name: String,
    /// `telegram`, `whatsapp` or `email`.
    pub channel: String,
    /// `telegram`, `fonnte`, `meta`, `gowa` or `smtp`.
    pub provider: String,
    pub phone_number_id: String,
    pub base_url: String,
    pub username: String,
    pub device_id: String,
    pub has_secret: bool,
    pub personal: bool,
    pub active: bool,
    #[ts(type = "number")]
    pub address_count: u64,
}

impl SenderResponse {
    #[must_use]
    pub fn new(sender: &notification_senders::Model, address_count: u64) -> Self {
        let config = sender.config();
        Self {
            id: sender.pid.to_string(),
            name: sender.name.clone(),
            channel: sender.channel.clone(),
            provider: sender.provider.clone(),
            phone_number_id: config.phone_number_id,
            base_url: config.base_url,
            username: config.username,
            device_id: config.device_id,
            has_secret: !sender.secret.is_empty(),
            personal: sender.personal,
            active: sender.active,
            address_count,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct AddressResponse {
    pub id: String,
    pub name: String,
    pub sender_id: String,
    pub sender_name: String,
    pub channel: String,
    pub target: String,
    pub thread_id: Option<String>,
    pub active: bool,
    /// Team event keys routed here.
    pub events: Vec<String>,
}

impl AddressResponse {
    #[must_use]
    pub fn new(
        address: &notification_addresses::Model,
        sender: &notification_senders::Model,
        events: Vec<String>,
    ) -> Self {
        Self {
            id: address.pid.to_string(),
            name: address.name.clone(),
            sender_id: sender.pid.to_string(),
            sender_name: sender.name.clone(),
            channel: sender.channel.clone(),
            target: address.target.clone(),
            thread_id: address.thread_id.clone(),
            active: address.active,
            events,
        }
    }
}

/// A team event and the addresses it goes to (Aturan).
#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct EventRoutes {
    pub key: String,
    /// The key's first part, which groups events on the page.
    pub module: String,
    pub description: String,
    pub address_ids: Vec<String>,
}

impl EventRoutes {
    /// Every team event, with the address pids of `routes` (`(event key, address pid)`).
    #[must_use]
    pub fn all(routes: &[(String, uuid::Uuid)]) -> Vec<Self> {
        EVENTS
            .iter()
            .filter(|(_, kind, _)| *kind == Kind::Team)
            .map(|(key, _, description)| Self {
                key: (*key).to_string(),
                module: key.split('.').next().unwrap_or_default().to_string(),
                description: (*description).to_string(),
                address_ids: routes
                    .iter()
                    .filter(|(k, _)| k == key)
                    .map(|(_, pid)| pid.to_string())
                    .collect(),
            })
            .collect()
    }
}

#[derive(Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export, export_to = "../frontend/src/bindings/")]
pub struct DeliveryResponse {
    pub id: String,
    pub event_key: String,
    pub channel: String,
    /// The address name, or the user's name for a personal notification.
    pub recipient: String,
    pub target: String,
    pub thread_id: Option<String>,
    pub title: String,
    pub body: Option<String>,
    /// `queued`, `sent` or `failed`.
    pub status: String,
    pub error: Option<String>,
    pub created_at: String,
    pub sent_at: Option<String>,
}

impl From<notification_deliveries::Model> for DeliveryResponse {
    fn from(d: notification_deliveries::Model) -> Self {
        Self {
            id: d.pid.to_string(),
            event_key: d.event_key,
            channel: d.channel,
            recipient: d.recipient,
            target: d.target,
            thread_id: d.thread_id,
            title: d.title,
            body: d.body,
            status: d.status,
            error: d.error,
            created_at: d.created_at.to_rfc3339(),
            sent_at: d.sent_at.map(|t| t.to_rfc3339()),
        }
    }
}
