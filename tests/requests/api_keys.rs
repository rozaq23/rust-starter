use loco_rs::testing::prelude::*;
use sea_orm::{ActiveModelTrait, ActiveValue};
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    models::roles,
    views::api_keys::{ApiScope, CreatedApiKey},
};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn keys_only_work_on_the_public_api() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/api-keys")
            .add_header(k, v)
            .json(&json!({ "name": "Sinkron HR", "scopes": ["users.read"], "expiresInDays": 30 }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let created: CreatedApiKey = serde_json::from_str(&res.text()).unwrap();
        assert!(created.secret.starts_with("sk_"));
        assert!(!res.text().contains("keyHash"));

        // Even a key carrying the permission the endpoint checks, or no valid key at all.
        for secret in [created.secret.as_str(), "sk_nothere_xxxxxxxx"] {
            for path in [
                "/api/internal/users",
                "/api/internal/me/profile",
                "/api/internal/api-keys",
                "/api/internal/auth/sessions",
            ] {
                let (k, v) = auth_header(secret);
                let res = request.get(path).add_header(k, v).await;
                assert_eq!(res.status_code(), 403, "{path}");
                assert!(res.text().contains("/api/v1"), "{}", res.text());
            }
        }
    })
    .await;
}

#[tokio::test]
#[serial]
async fn keys_only_carry_scopes_the_owner_may_grant() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let create = |body: serde_json::Value| {
            let (k, v) = auth_header(&admin.token);
            request
                .post("/api/internal/api-keys")
                .add_header(k, v)
                .json(&body)
        };
        let bad = [
            json!({ "name": "x", "scopes": ["users.read"] }),
            json!({ "name": "Kosong", "scopes": [] }),
            json!({ "name": "Asal", "scopes": ["*"] }),
            json!({ "name": "Asal", "scopes": ["core.iam.users.read"] }),
        ];
        for body in bad {
            assert_eq!(create(body.clone()).await.status_code(), 400, "{body}");
        }

        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        let res = request.get("/api/internal/api-keys").add_header(k, v).await;
        assert_eq!(res.status_code(), 403);

        // May read users but not change them: only `users.read` can go on a key.
        roles::ActiveModel {
            key: ActiveValue::Set("integrasi".into()),
            name: ActiveValue::Set("Integrasi".into()),
            is_active: ActiveValue::Set(true),
            is_system: ActiveValue::Set(false),
            permission_keys: ActiveValue::Set(json!([
                "core.settings.api_keys.manage",
                "core.iam.users.read"
            ])),
            ..Default::default()
        }
        .insert(&ctx.db)
        .await
        .unwrap();
        let reader =
            prepare_data::init_user_login(&request, &ctx, "integrasi@example.com", "integrasi")
                .await;
        let (k, v) = auth_header(&reader.token);
        let res = request
            .get("/api/internal/api-keys/scopes")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);
        let scopes: Vec<ApiScope> = serde_json::from_str(&res.text()).unwrap();
        let allowed: Vec<(&str, bool)> = scopes
            .iter()
            .map(|s| (s.scope.as_str(), s.allowed))
            .collect();
        assert_eq!(allowed, [("users.read", true), ("users.status", false)]);

        let grant = |scopes: serde_json::Value| {
            let (k, v) = auth_header(&reader.token);
            request
                .post("/api/internal/api-keys")
                .add_header(k, v)
                .json(&json!({ "name": "Sinkron HR", "scopes": scopes }))
        };
        assert_eq!(grant(json!(["users.status"])).await.status_code(), 400);
        assert_eq!(grant(json!(["users.read"])).await.status_code(), 200);
    })
    .await;
}
