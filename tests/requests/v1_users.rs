use chrono::{Duration, Utc};
use loco_rs::{testing::prelude::*, TestServer};
use sea_orm::{
    ActiveModelTrait, ActiveValue, ColumnTrait, EntityTrait, IntoActiveModel, PaginatorTrait,
    QueryFilter,
};
use serde_json::{json, Value};
use serial_test::serial;
use starter::{
    app::App,
    models::{api_keys, audit_logs, roles},
    views::api_keys::CreatedApiKey,
};

use super::prepare_data::{self, auth_header, LoggedInUser};

async fn key_for(request: &TestServer, owner: &LoggedInUser, scopes: Value) -> CreatedApiKey {
    let (k, v) = auth_header(&owner.token);
    let res = request
        .post("/api/internal/api-keys")
        .add_header(k, v)
        .json(&json!({ "name": "Sinkron HRIS", "scopes": scopes }))
        .await;
    assert_eq!(res.status_code(), 200, "{}", res.text());
    serde_json::from_str(&res.text()).unwrap()
}

#[tokio::test]
#[serial]
async fn other_systems_read_users_with_a_key() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let key = key_for(&request, &admin, json!(["users.read"])).await;
        let get = |path: String, secret: &str| {
            let (k, v) = auth_header(secret);
            request.get(&path).add_header(k, v)
        };

        // The public API takes API keys only.
        assert_eq!(request.get("/api/v1/users").await.status_code(), 401);
        let res = get("/api/v1/users".into(), &admin.token).await;
        assert_eq!(res.status_code(), 401, "{}", res.text());

        let res = get("/api/v1/users?per_page=1".into(), &key.secret).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let page: Value = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(page["total"], 2);
        assert_eq!(page["per_page"], 1);
        assert_eq!(page["data"].as_array().unwrap().len(), 1);

        let res = get(
            format!("/api/v1/users?email={}", "EMPLOYEE@example.com"),
            &key.secret,
        )
        .await;
        let page: Value = serde_json::from_str(&res.text()).unwrap();
        let user = &page["data"][0];
        assert_eq!(user["id"], employee.user.pid.to_string());
        assert_eq!(user["active"], true);
        assert_eq!(user["archived"], false);
        assert_eq!(user["invite_pending"], false);
        assert!(user["roles"][0]["key"].is_string(), "{user}");
        let mut fields: Vec<&str> = user
            .as_object()
            .unwrap()
            .keys()
            .map(String::as_str)
            .collect();
        fields.sort_unstable();
        assert_eq!(
            fields,
            [
                "active",
                "archived",
                "created_at",
                "display_name",
                "email",
                "id",
                "invite_pending",
                "name",
                "roles",
                "updated_at"
            ]
        );

        let res = get(format!("/api/v1/users/{}", employee.user.pid), &key.secret).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        // Without the scope, then expired, then revoked.
        let (k, v) = auth_header(&key.secret);
        let res = request
            .post(&format!("/api/v1/users/{}/deactivate", employee.user.pid))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 403, "{}", res.text());

        let stored = api_keys::Model::find_by_pid(&ctx.db, &key.api_key.id.parse().unwrap())
            .await
            .unwrap();
        let mut expired = stored.clone().into_active_model();
        expired.expires_at = ActiveValue::Set(Some((Utc::now() - Duration::minutes(1)).into()));
        expired.update(&ctx.db).await.unwrap();
        assert_eq!(
            get("/api/v1/users".into(), &key.secret).await.status_code(),
            401
        );
        let mut renewed = stored.into_active_model();
        renewed.expires_at = ActiveValue::Set(None);
        renewed.update(&ctx.db).await.unwrap();
        assert_eq!(
            get("/api/v1/users".into(), &key.secret).await.status_code(),
            200
        );

        let (k, v) = auth_header(&admin.token);
        let res = request
            .delete(&format!("/api/internal/api-keys/{}", key.api_key.id))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(
            get("/api/v1/users".into(), &key.secret).await.status_code(),
            401
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn other_systems_deactivate_and_reactivate_users() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let key = key_for(&request, &admin, json!(["users.read", "users.status"])).await;
        let post = |path: String| {
            let (k, v) = auth_header(&key.secret);
            request.post(&path).add_header(k, v)
        };
        let deactivated = || async {
            audit_logs::Entity::find()
                .filter(audit_logs::audit_logs::Column::Action.eq("user.deactivated"))
                .all(&ctx.db)
                .await
                .unwrap()
        };
        let before = Utc::now();

        let res = post(format!("/api/v1/users/{}/deactivate", employee.user.pid)).await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let user: Value = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(user["active"], false);
        let entries = deactivated().await;
        assert_eq!(entries.len(), 1);
        assert_eq!(
            entries[0].details,
            Some(json!({ "apiKey": "Sinkron HRIS" }))
        );
        // The employee's sessions ended with it.
        let (k, v) = auth_header(&employee.token);
        let res = request
            .get("/api/internal/me/profile")
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 401);

        // Again: nothing changes, nothing is recorded.
        let res = post(format!("/api/v1/users/{}/deactivate", employee.user.pid)).await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(deactivated().await.len(), 1);

        // The change shows up for a sync since `before`; the untouched admin does not.
        let since = before.to_rfc3339().replace('+', "%2B");
        let (k, v) = auth_header(&key.secret);
        let res = request
            .get(&format!("/api/v1/users?updated_since={since}"))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let page: Value = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(page["total"], 1, "{page}");
        assert_eq!(page["data"][0]["id"], employee.user.pid.to_string());

        let res = post(format!("/api/v1/users/{}/activate", employee.user.pid)).await;
        assert_eq!(res.status_code(), 200);
        assert_eq!(
            serde_json::from_str::<Value>(&res.text()).unwrap()["active"],
            true
        );

        // Not its own owner, not a super admin, not an archived user.
        let res = post(format!("/api/v1/users/{}/deactivate", admin.user.pid)).await;
        assert_eq!(res.status_code(), 403);
        let boss = prepare_data::create_user(&ctx, "boss@example.com", roles::SUPER_ADMIN).await;
        let res = post(format!("/api/v1/users/{}/deactivate", boss.pid)).await;
        assert_eq!(res.status_code(), 403);
        let fresh =
            starter::models::users::Model::find_by_pid(&ctx.db, &employee.user.pid.to_string())
                .await
                .unwrap();
        fresh.into_active_model().archive(&ctx.db).await.unwrap();
        let res = post(format!("/api/v1/users/{}/deactivate", employee.user.pid)).await;
        assert_eq!(res.status_code(), 409);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn a_key_stops_when_its_owner_loses_the_right() {
    request::<App, _, _>(|request, ctx| async move {
        let role = roles::ActiveModel {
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
        let owner =
            prepare_data::init_user_login(&request, &ctx, "integrasi@example.com", "integrasi")
                .await;
        let key = key_for(&request, &owner, json!(["users.read"])).await;
        let get = || {
            let (k, v) = auth_header(&key.secret);
            request.get("/api/v1/users").add_header(k, v)
        };
        assert_eq!(get().await.status_code(), 200);

        // Renaming a role marks its users changed.
        let before =
            starter::models::users::Model::find_by_pid(&ctx.db, &owner.user.pid.to_string())
                .await
                .unwrap()
                .updated_at;
        let role = role
            .into_active_model()
            .apply(
                &ctx.db,
                serde_json::from_value(json!({
                    "name": "Integrasi HR",
                    "permissionKeys": ["core.iam.users.read"]
                }))
                .unwrap(),
            )
            .await
            .unwrap();
        let after =
            starter::models::users::Model::find_by_pid(&ctx.db, &owner.user.pid.to_string())
                .await
                .unwrap()
                .updated_at;
        assert!(after > before);
        assert_eq!(role.name, "Integrasi HR");

        // No longer allowed to keep API keys: the key stops.
        assert_eq!(get().await.status_code(), 403);
        assert_eq!(
            api_keys::Entity::find().count(&ctx.db).await.unwrap(),
            1,
            "the key itself stays, for its owner to see and revoke"
        );
    })
    .await;
}
