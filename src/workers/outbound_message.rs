//! Sends chat notifications (Telegram, WhatsApp) in the background, so a slow or
//! unreachable gateway never blocks the request that triggered them.
//!
//! Not on `loco_rs::notifications`: its channels are Slack, a webhook and the
//! YAML-configured mailer, while these gateways (and the SMTP server) are configured
//! by an admin in Pengaturan and read when the job runs.

use std::time::Duration;

use loco_rs::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::models::{app_settings, users};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Chat {
    Telegram,
    WhatsApp,
}

impl Chat {
    #[must_use]
    pub const fn label(self) -> &'static str {
        match self {
            Self::Telegram => "Telegram",
            Self::WhatsApp => "WhatsApp",
        }
    }
}

/// The chats a user gets notifications on: the gateway is set up and the user gave
/// an address for it.
#[must_use]
pub fn chats_for(values: &app_settings::Values, user: &users::Model) -> Vec<(Chat, String)> {
    let mut chats = Vec::new();
    if values.telegram_token().is_some() {
        if let Some(chat_id) = user.telegram_chat_id.clone().filter(|c| !c.is_empty()) {
            chats.push((Chat::Telegram, chat_id));
        }
    }
    if values.whatsapp().is_some() {
        if let Some(number) = user.whatsapp_number.clone().filter(|n| !n.is_empty()) {
            chats.push((Chat::WhatsApp, number));
        }
    }
    chats
}

/// Send one message now.
///
/// # Errors
/// The gateway is not set up, unreachable, or refused the message.
pub async fn send(ctx: &AppContext, chat: Chat, to: &str, text: &str) -> Result<()> {
    let values = app_settings::Model::current(ctx).await?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| Error::Any(e.into()))?;
    let request = match chat {
        Chat::Telegram => {
            let token = values
                .telegram_token()
                .ok_or_else(|| Error::BadRequest("Token bot Telegram belum diisi.".into()))?;
            client
                .post(format!("https://api.telegram.org/bot{token}/sendMessage"))
                .json(&json!({ "chat_id": to, "text": text }))
        }
        Chat::WhatsApp => {
            let wa = values
                .whatsapp()
                .ok_or_else(|| Error::BadRequest("Penyedia WhatsApp belum diatur.".into()))?;
            if wa.provider == "meta" {
                client
                    .post(format!(
                        "https://graph.facebook.com/v21.0/{}/messages",
                        wa.phone_number_id
                    ))
                    .bearer_auth(&wa.token)
                    .json(&json!({
                        "messaging_product": "whatsapp",
                        "to": to,
                        "type": "text",
                        "text": { "body": text },
                    }))
            } else {
                client
                    .post("https://api.fonnte.com/send")
                    .header("Authorization", &wa.token)
                    .form(&[("target", to), ("message", text)])
            }
        }
    };
    let response = request.send().await.map_err(|e| {
        // The URL can carry the Telegram token; never log or show it.
        Error::BadRequest(format!(
            "{} tidak bisa dihubungi: {}",
            chat.label(),
            e.without_url()
        ))
    })?;
    let status = response.status();
    let body = response.text().await.unwrap_or_default();
    // Fonnte answers 200 with `"status": false` when it refuses a message.
    let refused = body.contains("\"status\":false") || body.contains("\"status\": false");
    if !status.is_success() || refused {
        let detail: String = body.chars().take(300).collect();
        return Err(Error::BadRequest(format!(
            "{} menolak pesan ({status}): {detail}",
            chat.label()
        )));
    }
    Ok(())
}

pub struct Worker {
    pub ctx: AppContext,
}

#[derive(Deserialize, Debug, Serialize)]
pub struct WorkerArgs {
    pub chat: Chat,
    pub to: String,
    pub text: String,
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

    async fn perform(&self, args: WorkerArgs) -> Result<()> {
        send(&self.ctx, args.chat, &args.to, &args.text).await
    }
}
