use chrono::{Duration, Utc};
use loco_rs::testing::prelude::*;
use sea_orm::{ActiveModelTrait, ActiveValue, IntoActiveModel};
use serde_json::json;
use serial_test::serial;
use starter::{app::App, models::api_keys, views::api_keys::CreatedApiKey};

use super::prepare_data::{self, auth_header};

#[tokio::test]
#[serial]
async fn a_key_acts_as_its_owner_within_its_permissions() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/api-keys")
            .add_header(k, v)
            .json(&json!({ "name": "Sinkron HR", "permissionKeys": ["core.iam.users.read"], "expiresInDays": 30 }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let created: CreatedApiKey = serde_json::from_str(&res.text()).unwrap();
        assert!(created.secret.starts_with("sk_"));
        assert!(!res.text().contains("keyHash"));
        let with_key = |path: &str| {
            let (k, v) = auth_header(&created.secret);
            request.get(path).add_header(k, v)
        };

        assert_eq!(with_key("/api/internal/users").await.status_code(), 200);
        assert_eq!(with_key("/api/internal/roles").await.status_code(), 403, "not one of the key's permissions");
        assert_eq!(with_key("/api/internal/me/profile").await.status_code(), 403, "account endpoints refuse keys");
        assert_eq!(with_key("/api/internal/api-keys").await.status_code(), 403, "a key cannot manage keys");
        assert_eq!(with_key("/api/internal/users").await.status_code(), 200);

        let (k, v) = auth_header("sk_nothere_xxxxxxxx");
        assert_eq!(request.get("/api/internal/users").add_header(k, v).await.status_code(), 401);

        // Expired, then deleted: refused.
        let key = api_keys::Model::find_by_pid(&ctx.db, &created.api_key.id.parse().unwrap())
            .await
            .unwrap();
        let mut active = key.clone().into_active_model();
        active.expires_at = ActiveValue::Set(Some((Utc::now() - Duration::minutes(1)).into()));
        active.update(&ctx.db).await.unwrap();
        assert_eq!(with_key("/api/internal/users").await.status_code(), 401);

        let (k, v) = auth_header(&admin.token);
        let res = request
            .delete(&format!("/api/internal/api-keys/{}", created.api_key.id))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(with_key("/api/internal/users").await.status_code(), 401);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn keys_only_carry_permissions_the_owner_holds() {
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
            json!({ "name": "x", "permissionKeys": ["core.iam.users.read"] }),
            json!({ "name": "Kosong", "permissionKeys": [] }),
            json!({ "name": "Asal", "permissionKeys": ["*"] }),
            json!({ "name": "Asal", "permissionKeys": ["made.up"] }),
        ];
        for body in bad {
            assert_eq!(create(body.clone()).await.status_code(), 400, "{body}");
        }

        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        let res = request.get("/api/internal/api-keys").add_header(k, v).await;
        assert_eq!(res.status_code(), 403);
    })
    .await;
}
