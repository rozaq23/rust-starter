use loco_rs::testing::prelude::*;
use serde_json::json;
use serial_test::serial;
use starter::{app::App, dtos::common::Page, views::audit_logs::AuditLogResponse};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn sign_ins_are_recorded_and_only_auditors_can_read_them() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        prepare_data::login(&request, "admin@example.com", "wrong-password").await;

        let (k, v) = auth_header(&admin.token);
        let res = request
            .get("/api/audit-logs?action=auth&search=ADMIN@")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let page: Page<AuditLogResponse> = serde_json::from_str(&res.text()).unwrap();
        let actions: Vec<&str> = page.items.iter().map(|l| l.action.as_str()).collect();
        // Newest first.
        assert_eq!(actions, ["auth.login_failed", "auth.login"]);
        assert_eq!(page.items[0].action_label, "Gagal masuk");

        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        let res = request.get("/api/audit-logs").add_header(k, v).await;
        assert_eq!(res.status_code(), 403);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn setting_changes_record_which_keys_but_not_the_values() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        request
            .put("/api/settings")
            .add_header(k, v)
            .json(&json!({ "values": { "email.smtp_password": "s3cret" } }))
            .await;

        let (k, v) = auth_header(&admin.token);
        let res = request
            .get("/api/audit-logs?action=setting.updated")
            .add_header(k, v)
            .await;
        let page: Page<AuditLogResponse> = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(page.items.len(), 1);
        assert_eq!(
            page.items[0].details,
            Some(json!({ "changed": ["email.smtp_password"] }))
        );
        assert!(!res.text().contains("s3cret"));
    })
    .await;
}
