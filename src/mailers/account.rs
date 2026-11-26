//! Account emails (invitation, password reset, notifications, settings test).
//!
//! Delivery goes through the SMTP server configured in Pengaturan > Email when one is
//! set, otherwise through the `mailer:` block of config/*.yaml (`ctx.mailer`).

#![allow(non_upper_case_globals)]

use loco_rs::{mailer::EmailSender, prelude::*};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{models::app_settings, workers::outbound_mail};

static invite: Dir<'_> = include_dir!("src/mailers/account/invite");
static reset_password: Dir<'_> = include_dir!("src/mailers/account/reset_password");
static test: Dir<'_> = include_dir!("src/mailers/account/test");
static notification: Dir<'_> = include_dir!("src/mailers/account/notification");

/// Which account email to send.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub enum Template {
    Invite,
    ResetPassword,
    Test,
    Notification,
}

impl Template {
    fn dir(self) -> &'static Dir<'static> {
        match self {
            Self::Invite => &invite,
            Self::ResetPassword => &reset_password,
            Self::Test => &test,
            Self::Notification => &notification,
        }
    }
}

#[allow(clippy::module_name_repetitions)]
pub struct Account {}
impl Mailer for Account {}

impl Account {
    /// Queue an email; the `OutboundMail` worker sends it.
    ///
    /// # Errors
    /// When the job cannot be queued.
    pub async fn deliver_later(
        ctx: &AppContext,
        template: Template,
        to: &str,
        locals: Value,
    ) -> Result<()> {
        outbound_mail::Worker::perform_later(
            ctx,
            outbound_mail::WorkerArgs {
                template,
                to: to.to_string(),
                locals,
            },
        )
        .await?;
        Ok(())
    }

    /// Render and send right away (the worker, and the settings "send test" button,
    /// which needs the SMTP error to show the admin).
    ///
    /// # Errors
    /// Rendering or SMTP failure.
    pub async fn send_now(
        ctx: &AppContext,
        template: Template,
        to: &str,
        mut locals: Value,
    ) -> Result<()> {
        let values = app_settings::Model::current(ctx).await?;
        if let Value::Object(map) = &mut locals {
            map.entry("app_name")
                .or_insert_with(|| Value::String(values.app_name()));
        }
        let mut ctx = ctx.clone();
        if let Some(smtp) = values.smtp() {
            ctx.mailer = Some(EmailSender::smtp(&smtp)?);
        }
        Self::mail_template_now(
            &ctx,
            template.dir(),
            mailer::Args {
                from: values.mail_from(),
                to: to.to_string(),
                locals,
                ..Default::default()
            },
        )
        .await
    }
}
