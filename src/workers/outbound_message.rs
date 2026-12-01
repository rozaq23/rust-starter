//! Sends one queued notification delivery (Telegram, WhatsApp or email) in the background,
//! so a slow or unreachable gateway never blocks the request that emitted the event, and
//! records how it went on the delivery row (Notifikasi › Riwayat).
//!
//! Not on `loco_rs::notifications`: its channels are Slack, a webhook and the YAML-configured
//! mailer, while these senders are set up by an admin in Notifikasi › Pengirim.

use std::time::Duration;

use loco_rs::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{
    mailers::account::{Account, Template},
    models::{notification_deliveries, notification_senders},
};

const TELEGRAM_API: &str = "https://api.telegram.org";

/// The gateway's name in messages.
fn label(provider: &str) -> &'static str {
    match provider {
        "telegram" => "Telegram",
        "fonnte" => "Fonnte",
        "meta" => "WhatsApp Cloud API",
        "gowa" => "GOWA",
        _ => "Email",
    }
}

/// GOWA addresses people as `<number>@s.whatsapp.net`; groups (`…@g.us`) stay as they are.
fn gowa_jid(target: &str) -> String {
    if target.contains('@') {
        target.to_string()
    } else {
        format!("{target}@s.whatsapp.net")
    }
}

/// The HTTP request that sends `text` to `target` through a chat sender (not smtp).
pub fn request(
    client: &reqwest::Client,
    sender: &notification_senders::Model,
    target: &str,
    thread_id: Option<&str>,
    text: &str,
) -> reqwest::RequestBuilder {
    let config = sender.config();
    let base = config.base_url.trim_end_matches('/');
    match sender.provider.as_str() {
        "telegram" => {
            let base = if base.is_empty() { TELEGRAM_API } else { base };
            let mut body = json!({ "chat_id": target, "text": text });
            if let Some(thread) = thread_id.and_then(|t| t.parse::<i64>().ok()) {
                body["message_thread_id"] = thread.into();
            }
            client
                .post(format!("{base}/bot{}/sendMessage", sender.secret))
                .json(&body)
        }
        "meta" => client
            .post(format!(
                "https://graph.facebook.com/v21.0/{}/messages",
                config.phone_number_id
            ))
            .bearer_auth(&sender.secret)
            .json(&json!({
                "messaging_product": "whatsapp",
                "to": target,
                "type": "text",
                "text": { "body": text },
            })),
        "gowa" => {
            let mut req = client
                .post(format!("{base}/send/message"))
                .json(&json!({ "phone": gowa_jid(target), "message": text }));
            if !config.username.is_empty() {
                req = req.basic_auth(&config.username, Some(&sender.secret));
            }
            if !config.device_id.is_empty() {
                req = req.header("X-Device-Id", &config.device_id);
            }
            req
        }
        _ => client
            .post("https://api.fonnte.com/send")
            .header("Authorization", &sender.secret)
            .form(&[("target", target), ("message", text)]),
    }
}

/// The gateway did not take the message: a non-2xx answer, or Fonnte's 200 with
/// `"status": false`.
#[must_use]
pub fn is_refused(status: u16, body: &str) -> bool {
    !(200..300).contains(&status)
        || body.contains("\"status\":false")
        || body.contains("\"status\": false")
}

/// The plain-text message for chats.
fn chat_text(delivery: &notification_deliveries::Model) -> String {
    let mut text = delivery.title.clone();
    for part in [delivery.body.as_deref(), delivery.link.as_deref()]
        .into_iter()
        .flatten()
    {
        text.push_str("\n\n");
        text.push_str(part);
    }
    text
}

/// Send one delivery through its sender. The error is shown to admins, so it never holds a
/// token (the Telegram URL does, hence `without_url`).
async fn send(
    ctx: &AppContext,
    sender: &notification_senders::Model,
    delivery: &notification_deliveries::Model,
) -> std::result::Result<(), String> {
    if sender.provider == "smtp" {
        return Account::send_now(
            ctx,
            Template::Notification,
            &delivery.target,
            json!({ "title": delivery.title, "body": delivery.body, "link": delivery.link }),
        )
        .await
        .map_err(|e| format!("Email gagal dikirim: {e}"));
    }
    let name = label(&sender.provider);
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| e.without_url().to_string())?;
    let response = request(
        &client,
        sender,
        &delivery.target,
        delivery.thread_id.as_deref(),
        &chat_text(delivery),
    )
    .send()
    .await
    .map_err(|e| format!("{name} tidak bisa dihubungi: {}", e.without_url()))?;
    let status = response.status();
    let body = response.text().await.unwrap_or_default();
    if is_refused(status.as_u16(), &body) {
        // Some servers echo the request path, which holds the Telegram token.
        let body = if sender.secret.is_empty() {
            body
        } else {
            body.replace(&sender.secret, "•••")
        };
        let detail: String = body.chars().take(300).collect();
        return Err(format!("{name} menolak pesan ({status}): {detail}"));
    }
    Ok(())
}

/// Send a delivery now and record the outcome on it.
///
/// # Errors
/// Database failure (a refused message is recorded, not returned).
pub async fn deliver(
    ctx: &AppContext,
    delivery: notification_deliveries::Model,
) -> Result<notification_deliveries::Model> {
    let sender = match delivery.sender_id {
        Some(id) => {
            notification_senders::Entity::find_by_id(id)
                .one(&ctx.db)
                .await?
        }
        None => None,
    };
    let outcome = match sender {
        Some(sender) => send(ctx, &sender, &delivery).await,
        None => Err("Pengirim sudah dihapus.".to_string()),
    };
    Ok(delivery.mark(&ctx.db, outcome).await?)
}

pub struct Worker {
    pub ctx: AppContext,
}

#[derive(Deserialize, Debug, Serialize)]
pub struct WorkerArgs {
    /// The delivery's `pid`.
    pub delivery: Uuid,
}

#[async_trait]
impl BackgroundWorker<WorkerArgs> for Worker {
    fn build(ctx: &AppContext) -> Self {
        Self { ctx: ctx.clone() }
    }

    fn class_name() -> String {
        "OutboundMessage".to_string()
    }

    fn tags() -> Vec<String> {
        Vec::new()
    }

    /// A refused message is recorded on the row and not retried.
    async fn perform(&self, args: WorkerArgs) -> Result<()> {
        let delivery =
            notification_deliveries::Model::find_by_pid(&self.ctx.db, &args.delivery).await?;
        deliver(&self.ctx, delivery).await?;
        Ok(())
    }
}
