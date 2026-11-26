//! Sends account emails in the background (Redis queue in production), so a slow or
//! unreachable SMTP server never blocks the request that triggered the email.

use loco_rs::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::mailers::account::{Account, Template};

pub struct Worker {
    pub ctx: AppContext,
}

#[derive(Deserialize, Debug, Serialize)]
pub struct WorkerArgs {
    pub template: Template,
    pub to: String,
    pub locals: Value,
}

#[async_trait]
impl BackgroundWorker<WorkerArgs> for Worker {
    fn build(ctx: &AppContext) -> Self {
        Self { ctx: ctx.clone() }
    }

    fn class_name() -> String {
        "OutboundMail".to_string()
    }

    fn tags() -> Vec<String> {
        Vec::new()
    }

    async fn perform(&self, args: WorkerArgs) -> Result<()> {
        Account::send_now(&self.ctx, args.template, &args.to, args.locals).await
    }
}
