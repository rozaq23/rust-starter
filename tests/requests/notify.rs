use loco_rs::testing::prelude::*;
use migration::{
    m20261130_050000_notification_engine_data as engine_data, MigrationTrait, SchemaManager,
};
use sea_orm::{ActiveModelTrait, ActiveValue, ColumnTrait, EntityTrait, QueryFilter};
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    models::{
        _entities::app_settings, notification_addresses, notification_deliveries,
        notification_routes, notification_senders, roles, users,
    },
    views::{
        notifications::ChannelResult,
        notify::{AddressResponse, EventRoutes, SenderResponse},
    },
};

use super::prepare_data::{self, auth_header};

/// A stand-in gateway on 127.0.0.1: records each request body and answers like GOWA.
async fn mock_gateway() -> (String, std::sync::Arc<std::sync::Mutex<Vec<String>>>) {
    use std::sync::{Arc, Mutex};
    let seen: Arc<Mutex<Vec<String>>> = Arc::default();
    let record = seen.clone();
    let app = axum::Router::new().fallback(move |body: String| {
        let record = record.clone();
        async move {
            record.lock().unwrap().push(body);
            axum::Json(json!({ "code": "SUCCESS", "message": "ok" }))
        }
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    (url, seen)
}

async fn add_sender(
    ctx: &loco_rs::app::AppContext,
    provider: &str,
    config: serde_json::Value,
    secret: &str,
    active: bool,
) -> notification_senders::Model {
    let channel = match provider {
        "telegram" => "telegram",
        "smtp" => "email",
        _ => "whatsapp",
    };
    notification_senders::ActiveModel {
        name: ActiveValue::Set(format!("{provider} sender")),
        channel: ActiveValue::Set(channel.into()),
        provider: ActiveValue::Set(provider.into()),
        config: ActiveValue::Set(config),
        secret: ActiveValue::Set(secret.into()),
        personal: ActiveValue::Set(false),
        active: ActiveValue::Set(active),
        ..Default::default()
    }
    .insert(&ctx.db)
    .await
    .unwrap()
}

async fn add_address(
    ctx: &loco_rs::app::AppContext,
    sender: &notification_senders::Model,
    name: &str,
    target: &str,
    active: bool,
    event: &str,
) -> notification_addresses::Model {
    let address = notification_addresses::ActiveModel {
        name: ActiveValue::Set(name.into()),
        target: ActiveValue::Set(target.into()),
        thread_id: ActiveValue::Set(None),
        active: ActiveValue::Set(active),
        notification_sender_id: ActiveValue::Set(sender.id),
        ..Default::default()
    }
    .insert(&ctx.db)
    .await
    .unwrap();
    notification_routes::ActiveModel {
        event_key: ActiveValue::Set(event.into()),
        notification_address_id: ActiveValue::Set(address.id),
        ..Default::default()
    }
    .insert(&ctx.db)
    .await
    .unwrap();
    address
}

async fn deliveries(ctx: &loco_rs::app::AppContext) -> Vec<notification_deliveries::Model> {
    notification_deliveries::Entity::find()
        .all(&ctx.db)
        .await
        .unwrap()
}

async fn deactivate(request: &loco_rs::TestServer, token: &str, who: &users::Model) {
    let (k, v) = auth_header(token);
    let res = request
        .post(&format!("/api/internal/users/{}/deactivate", who.pid))
        .add_header(k, v)
        .await;
    assert_eq!(res.status_code(), 200, "{}", res.text());
}

#[tokio::test]
#[serial]
async fn a_team_event_reaches_its_routed_addresses() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee =
            prepare_data::create_user(&ctx, "budi@example.com", roles::DEFAULT_ROLE).await;
        let (url, seen) = mock_gateway().await;
        let gowa = add_sender(&ctx, "gowa", json!({ "base_url": url }), "", true).await;
        let key = "core.iam.users.deactivated";
        add_address(&ctx, &gowa, "Developer", "120363@g.us", true, key).await;

        deactivate(&request, &admin.token, &employee).await;

        let seen = seen.lock().unwrap().clone();
        assert_eq!(seen.len(), 1);
        let body: serde_json::Value = serde_json::from_str(&seen[0]).unwrap();
        assert_eq!(body["phone"], "120363@g.us");
        assert!(body["message"]
            .as_str()
            .unwrap()
            .contains("budi@example.com"));
        let rows = deliveries(&ctx).await;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].status, notification_deliveries::SENT);
        assert_eq!(rows[0].recipient, "Developer");
        assert_eq!(rows[0].event_key, key);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn a_dead_gateway_fails_the_delivery_not_the_request() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee =
            prepare_data::create_user(&ctx, "budi@example.com", roles::DEFAULT_ROLE).await;
        let dead = json!({ "base_url": "http://127.0.0.1:9" });
        let gowa = add_sender(&ctx, "gowa", dead.clone(), "", true).await;
        let bot = add_sender(&ctx, "telegram", dead, "999:SECRET", true).await;
        let key = "core.iam.users.deactivated";
        add_address(&ctx, &gowa, "Grup WA", "120363@g.us", true, key).await;
        add_address(&ctx, &bot, "Grup Telegram", "-100200", true, key).await;

        deactivate(&request, &admin.token, &employee).await;

        let rows = deliveries(&ctx).await;
        assert_eq!(rows.len(), 2);
        for row in rows {
            assert_eq!(row.status, notification_deliveries::FAILED);
            let error = row.error.unwrap();
            assert!(!error.is_empty());
            assert!(!error.contains("SECRET"), "{error}");
        }
    })
    .await;
}

#[tokio::test]
#[serial]
async fn inactive_addresses_and_senders_are_skipped() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee =
            prepare_data::create_user(&ctx, "budi@example.com", roles::DEFAULT_ROLE).await;
        let (url, seen) = mock_gateway().await;
        let key = "core.iam.users.deactivated";
        let on = add_sender(&ctx, "gowa", json!({ "base_url": url }), "", true).await;
        let off = add_sender(&ctx, "gowa", json!({ "base_url": url }), "", false).await;
        add_address(&ctx, &on, "Mati", "1@g.us", false, key).await;
        add_address(&ctx, &off, "Pengirim mati", "2@g.us", true, key).await;

        deactivate(&request, &admin.token, &employee).await;

        assert!(seen.lock().unwrap().is_empty());
        assert!(deliveries(&ctx).await.is_empty());
    })
    .await;
}

#[tokio::test]
#[serial]
async fn personal_events_go_to_the_user_only() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (url, seen) = mock_gateway().await;
        let gowa = add_sender(&ctx, "gowa", json!({ "base_url": url }), "", true).await;
        // A route on a personal event is never followed.
        let key = "core.iam.users.roles_changed";
        add_address(&ctx, &gowa, "Developer", "1@g.us", true, key).await;

        let (k, v) = auth_header(&admin.token);
        let role = roles::Model::find_by_key(&ctx.db, roles::SUPER_ADMIN)
            .await
            .unwrap();
        let res = request
            .put(&format!("/api/internal/users/{}/roles", employee.user.pid))
            .add_header(k, v)
            .json(&json!({ "roleIds": [role.pid] }))
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        assert!(seen.lock().unwrap().is_empty());
        let rows = deliveries(&ctx).await;
        assert_eq!(rows.len(), 1, "only the personal email");
        assert_eq!(rows[0].channel, "email");
        assert_eq!(rows[0].target, employee.user.email);
        assert_eq!(rows[0].user_id, Some(employee.user.id));
        assert_eq!(rows[0].status, notification_deliveries::SENT);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn upgrade_turns_old_settings_into_personal_senders() {
    request::<App, _, _>(|_request, ctx| async move {
        // Boot already ran the migration on an empty install; start over from old settings.
        notification_senders::Entity::delete_many()
            .exec(&ctx.db)
            .await
            .unwrap();
        for (key, value) in [
            ("telegram_bot_token", json!("123:abc")),
            ("whatsapp_provider", json!("fonnte")),
            ("whatsapp_token", json!("tok")),
            ("email_enabled", json!(false)),
        ] {
            app_settings::ActiveModel {
                group: ActiveValue::Set("notifications".into()),
                key: ActiveValue::Set(key.into()),
                value: ActiveValue::Set(value),
                ..Default::default()
            }
            .insert(&ctx.db)
            .await
            .unwrap();
        }
        let role = roles::Model::find_by_key(&ctx.db, roles::DEFAULT_ROLE)
            .await
            .unwrap();
        // Written as an old install stored it; the role model no longer accepts the old key.
        roles::Entity::update_many()
            .col_expr(
                roles::roles::Column::PermissionKeys,
                sea_orm::sea_query::Expr::value(json!([
                    "core.settings.notifications.read",
                    "core.iam.users.read"
                ])),
            )
            .filter(roles::roles::Column::Id.eq(role.id))
            .exec(&ctx.db)
            .await
            .unwrap();

        engine_data::Migration
            .up(&SchemaManager::new(&ctx.db))
            .await
            .unwrap();

        let senders = notification_senders::Entity::find()
            .all(&ctx.db)
            .await
            .unwrap();
        let by = |provider: &str| {
            senders
                .iter()
                .find(|s| s.provider == provider)
                .unwrap_or_else(|| panic!("no {provider} sender"))
        };
        assert_eq!(senders.len(), 3);
        assert!(!by("smtp").personal);
        assert_eq!(by("smtp").channel, "email");
        assert!(by("telegram").personal);
        assert_eq!(by("telegram").secret, "123:abc");
        assert!(by("fonnte").personal);
        assert_eq!(by("fonnte").channel, "whatsapp");
        assert_eq!(by("fonnte").secret, "tok");
        let left = app_settings::Entity::find()
            .filter(app_settings::Column::Group.eq("notifications"))
            .all(&ctx.db)
            .await
            .unwrap();
        assert!(left.is_empty());

        let role = roles::Model::find_by_key(&ctx.db, roles::DEFAULT_ROLE)
            .await
            .unwrap();
        assert_eq!(
            role.permission_keys(),
            vec![
                "core.notifications.senders.read",
                "core.notifications.addresses.read",
                "core.notifications.routes.read",
                "core.notifications.deliveries.read",
                "core.iam.users.read",
            ]
        );
    })
    .await;
}

async fn call(
    request: &loco_rs::TestServer,
    token: &str,
    method: &str,
    path: &str,
    body: Option<serde_json::Value>,
) -> axum_test::TestResponse {
    let (k, v) = auth_header(token);
    let url = format!("/api/internal/notify{path}");
    let req = match method {
        "GET" => request.get(&url),
        "POST" => request.post(&url),
        "PUT" => request.put(&url),
        _ => request.delete(&url),
    }
    .add_header(k, v);
    match body {
        Some(body) => req.json(&body).await,
        None => req.await,
    }
}

#[tokio::test]
#[serial]
async fn senders_never_return_their_secret() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let (url, seen) = mock_gateway().await;
        let res = call(
            &request,
            &admin.token,
            "POST",
            "/senders",
            Some(json!({
                "name": "GOWA kantor", "provider": "gowa", "baseUrl": url,
                "username": "admin", "secret": "RAHASIA-GOWA", "personal": false, "active": true,
            })),
        )
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let sender: SenderResponse = serde_json::from_str(&res.text()).unwrap();
        assert!(sender.has_secret);
        assert_eq!(sender.channel, "whatsapp");

        let list = call(&request, &admin.token, "GET", "/senders", None).await;
        assert_eq!(list.status_code(), 200);
        assert!(!list.text().contains("RAHASIA"), "{}", list.text());

        // Saving with the secret left empty keeps the stored one.
        let res = call(
            &request,
            &admin.token,
            "PUT",
            &format!("/senders/{}", sender.id),
            Some(json!({
                "name": "GOWA kantor 2", "provider": "gowa", "baseUrl": url,
                "username": "admin", "secret": "", "personal": false, "active": true,
            })),
        )
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let stored = notification_senders::Entity::find()
            .filter(notification_senders::Column::Name.eq("GOWA kantor 2"))
            .one(&ctx.db)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(stored.secret, "RAHASIA-GOWA");

        // The test button sends through it at once and reports the result.
        let res = call(
            &request,
            &admin.token,
            "POST",
            "/addresses",
            Some(json!({
                "name": "Developer", "senderId": sender.id, "target": "120363@g.us", "active": true,
            })),
        )
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let address: AddressResponse = serde_json::from_str(&res.text()).unwrap();
        let res = call(
            &request,
            &admin.token,
            "POST",
            &format!("/addresses/{}/test", address.id),
            None,
        )
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let result: ChannelResult = serde_json::from_str(&res.text()).unwrap();
        assert!(result.ok, "{}", result.message);
        assert_eq!(seen.lock().unwrap().len(), 1);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn meta_senders_cannot_serve_team_addresses() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let res = call(&request, &admin.token, "POST", "/senders", Some(json!({
            "name": "Meta", "provider": "meta", "phoneNumberId": "123", "secret": "t",
            "personal": true, "active": true,
        })))
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let meta: SenderResponse = serde_json::from_str(&res.text()).unwrap();
        let res = call(&request, &admin.token, "POST", "/addresses", Some(json!({
            "name": "Tim", "senderId": meta.id, "target": "6281234567890", "active": true,
        })))
        .await;
        assert_eq!(res.status_code(), 400, "{}", res.text());

        // Targets are checked per channel too.
        let bot = add_sender(&ctx, "telegram", json!({}), "1:x", true).await;
        let res = call(&request, &admin.token, "POST", "/addresses", Some(json!({
            "name": "Tim", "senderId": bot.pid, "target": "bukan id", "active": true,
        })))
        .await;
        assert_eq!(res.status_code(), 400, "{}", res.text());
        let res = call(&request, &admin.token, "POST", "/addresses", Some(json!({
            "name": "Kanal", "senderId": bot.pid, "target": "@kanal_ops", "threadId": "7", "active": true,
        })))
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
    })
    .await;
}

#[tokio::test]
#[serial]
async fn routes_only_take_team_events() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let gowa = add_sender(&ctx, "gowa", json!({ "base_url": "http://x" }), "", true).await;
        let address = add_address(
            &ctx,
            &gowa,
            "Dev",
            "1@g.us",
            true,
            "core.iam.users.activated",
        )
        .await;

        let body = json!({ "addressIds": [address.pid] });
        let res = call(
            &request,
            &admin.token,
            "PUT",
            "/events/core.iam.users.roles_changed",
            Some(body.clone()),
        )
        .await;
        assert_eq!(res.status_code(), 400, "{}", res.text());
        let res = call(
            &request,
            &admin.token,
            "PUT",
            "/events/core.iam.users.deactivated",
            Some(body),
        )
        .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        let res = call(&request, &admin.token, "GET", "/events", None).await;
        let events: Vec<EventRoutes> = serde_json::from_str(&res.text()).unwrap();
        assert!(events
            .iter()
            .all(|e| e.key != "core.iam.users.roles_changed"));
        let deactivated = events
            .iter()
            .find(|e| e.key == "core.iam.users.deactivated")
            .unwrap();
        assert_eq!(deactivated.module, "core");
        assert_eq!(deactivated.address_ids, vec![address.pid.to_string()]);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn each_page_has_its_own_permission() {
    request::<App, _, _>(|request, ctx| async move {
        roles::Model::create(
            &ctx.db,
            &roles::CreateParams {
                key: "riwayat_saja".into(),
                name: "Riwayat saja".into(),
                description: None,
                group_name: None,
                permission_keys: vec!["core.notifications.deliveries.read".into()],
            },
        )
        .await
        .unwrap();
        let user =
            prepare_data::init_user_login(&request, &ctx, "lihat@example.com", "riwayat_saja")
                .await;
        assert_eq!(
            call(&request, &user.token, "GET", "/deliveries", None)
                .await
                .status_code(),
            200
        );
        assert_eq!(
            call(&request, &user.token, "GET", "/senders", None)
                .await
                .status_code(),
            403
        );
        assert_eq!(
            call(&request, &user.token, "GET", "/addresses", None)
                .await
                .status_code(),
            403
        );
        assert_eq!(
            call(&request, &user.token, "GET", "/events", None)
                .await
                .status_code(),
            403
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn deliveries_filter_by_range_and_status() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee =
            prepare_data::create_user(&ctx, "budi@example.com", roles::DEFAULT_ROLE).await;
        let (url, _seen) = mock_gateway().await;
        let ok = add_sender(&ctx, "gowa", json!({ "base_url": url }), "", true).await;
        let dead = add_sender(
            &ctx,
            "gowa",
            json!({ "base_url": "http://127.0.0.1:9" }),
            "",
            true,
        )
        .await;
        let key = "core.iam.users.deactivated";
        add_address(&ctx, &ok, "Hidup", "1@g.us", true, key).await;
        add_address(&ctx, &dead, "Mati", "2@g.us", true, key).await;
        deactivate(&request, &admin.token, &employee).await;

        let page = |q: &str| {
            let q = q.to_string();
            let token = admin.token.clone();
            let request = &request;
            async move {
                let res = call(request, &token, "GET", &format!("/deliveries?{q}"), None).await;
                assert_eq!(res.status_code(), 200, "{}", res.text());
                serde_json::from_str::<serde_json::Value>(&res.text()).unwrap()
            }
        };
        assert_eq!(page("").await["total_items"], 2);
        let failed = page("status=failed").await;
        assert_eq!(failed["total_items"], 1);
        assert_eq!(failed["items"][0]["recipient"], "Mati");
        assert_eq!(page("from=2999-01-01T00:00:00Z").await["total_items"], 0);
        assert_eq!(page("to=2000-01-01T00:00:00Z").await["total_items"], 0);
    })
    .await;
}

/// A wrong server that answers 404 and echoes the path it was asked for, as many do.
async fn echoing_404() -> String {
    let app = axum::Router::new().fallback(|uri: axum::http::Uri| async move {
        (
            axum::http::StatusCode::NOT_FOUND,
            format!("Cannot POST {}", uri.path()),
        )
    });
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    url
}

#[tokio::test]
#[serial]
async fn a_refusal_that_echoes_the_token_does_not_show_it() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee =
            prepare_data::create_user(&ctx, "budi@example.com", roles::DEFAULT_ROLE).await;
        let url = echoing_404().await;
        let bot = add_sender(
            &ctx,
            "telegram",
            json!({ "base_url": url }),
            "999:SECRET",
            true,
        )
        .await;
        add_address(
            &ctx,
            &bot,
            "Grup",
            "-100200",
            true,
            "core.iam.users.deactivated",
        )
        .await;

        deactivate(&request, &admin.token, &employee).await;

        let rows = deliveries(&ctx).await;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].status, notification_deliveries::FAILED);
        let error = rows[0].error.clone().unwrap();
        assert!(error.contains("Cannot POST"), "{error}");
        assert!(!error.contains("SECRET"), "{error}");
    })
    .await;
}

#[tokio::test]
#[serial]
async fn a_sender_keeps_its_provider() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let fonnte = add_sender(&ctx, "fonnte", json!({}), "tok", true).await;
        // Switching providers would send the stored token to another host, and could turn a
        // team sender into Meta.
        for provider in ["meta", "telegram", "gowa"] {
            let res = call(
                &request,
                &admin.token,
                "PUT",
                &format!("/senders/{}", fonnte.pid),
                Some(json!({
                    "name": "x", "provider": provider, "phoneNumberId": "1", "baseUrl": "http://x",
                    "secret": "", "personal": false, "active": true,
                })),
            )
            .await;
            assert_eq!(res.status_code(), 400, "{provider}: {}", res.text());
        }
        let stored = notification_senders::Model::find_by_pid(&ctx.db, &fonnte.pid)
            .await
            .unwrap();
        assert_eq!(stored.provider, "fonnte");
    })
    .await;
}

#[tokio::test]
#[serial]
async fn pages_load_what_they_show_with_their_own_permission() {
    request::<App, _, _>(|request, ctx| async move {
        for (key, perms) in [
            ("hanya_aturan", vec!["core.notifications.routes.read"]),
            (
                "hanya_alamat",
                vec![
                    "core.notifications.addresses.read",
                    "core.notifications.addresses.update",
                ],
            ),
        ] {
            roles::Model::create(
                &ctx.db,
                &roles::CreateParams {
                    key: key.into(),
                    name: key.into(),
                    description: None,
                    group_name: None,
                    permission_keys: perms.into_iter().map(String::from).collect(),
                },
            )
            .await
            .unwrap();
        }
        let rules =
            prepare_data::init_user_login(&request, &ctx, "aturan@example.com", "hanya_aturan")
                .await;
        let addr =
            prepare_data::init_user_login(&request, &ctx, "alamat@example.com", "hanya_alamat")
                .await;
        // Aturan lists the addresses to pick from; the address form lists the senders.
        assert_eq!(
            call(&request, &rules.token, "GET", "/addresses", None)
                .await
                .status_code(),
            200
        );
        assert_eq!(
            call(&request, &addr.token, "GET", "/senders", None)
                .await
                .status_code(),
            200
        );
        // Neither can change what they only pick from.
        let res = call(
            &request,
            &rules.token,
            "POST",
            "/addresses",
            Some(json!({
                "name": "x", "senderId": uuid::Uuid::new_v4(), "target": "1@g.us", "active": true,
            })),
        )
        .await;
        assert_eq!(res.status_code(), 403);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn activating_an_active_user_tells_nobody() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let employee =
            prepare_data::create_user(&ctx, "budi@example.com", roles::DEFAULT_ROLE).await;
        let (url, seen) = mock_gateway().await;
        let gowa = add_sender(&ctx, "gowa", json!({ "base_url": url }), "", true).await;
        add_address(
            &ctx,
            &gowa,
            "Dev",
            "1@g.us",
            true,
            "core.iam.users.activated",
        )
        .await;

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post(&format!("/api/internal/users/{}/activate", employee.pid))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());

        assert!(seen.lock().unwrap().is_empty());
        assert!(deliveries(&ctx).await.is_empty());
    })
    .await;
}
