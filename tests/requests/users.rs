use loco_rs::testing::prelude::*;
use sea_orm::IntoActiveModel;
use serial_test::serial;
use starter::{
    app::App,
    models::{roles, users},
    views::users::{Created, UserList},
};

use super::prepare_data::{self, auth_header, USER_PASSWORD};

#[tokio::test]
#[serial]
async fn anonymous_and_employee_are_rejected() {
    request::<App, _, _>(|request, ctx| async move {
        assert_eq!(request.get("/api/internal/users").await.status_code(), 401);
        let employee = prepare_data::init_employee(&request, &ctx).await;
        let (k, v) = auth_header(&employee.token);
        assert_eq!(
            request
                .get("/api/internal/users")
                .add_header(k, v)
                .await
                .status_code(),
            403
        );
    })
    .await;
}

#[tokio::test]
#[serial]
async fn admin_lists_searches_and_filters_users() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        prepare_data::create_user(&ctx, "alice@example.com", roles::DEFAULT_ROLE).await;
        let bob = prepare_data::create_user(&ctx, "bob@example.com", roles::DEFAULT_ROLE).await;
        bob.into_active_model()
            .set_active(&ctx.db, false)
            .await
            .unwrap();

        let (k, v) = auth_header(&admin.token);
        let res = request.get("/api/internal/users").add_header(k, v).await;
        let list: UserList = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(list.total, 3);

        let (k, v) = auth_header(&admin.token);
        // Case-insensitive on every database (Postgres LIKE is case-sensitive).
        let res = request
            .get("/api/internal/users?search=ALICE")
            .add_header(k, v)
            .await;
        let list: UserList = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(list.total, 1);
        assert_eq!(list.data[0].roles[0].key, roles::DEFAULT_ROLE);

        let (k, v) = auth_header(&admin.token);
        let res = request
            .get("/api/internal/users?banned=true")
            .add_header(k, v)
            .await;
        let list: UserList = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(
            list.data
                .iter()
                .map(|u| u.email.as_str())
                .collect::<Vec<_>>(),
            ["bob@example.com"]
        );

        let super_admin = roles::Model::find_by_key(&ctx.db, roles::SUPER_ADMIN)
            .await
            .unwrap();
        let (k, v) = auth_header(&admin.token);
        let res = request
            .get(&format!(
                "/api/internal/users?roleId={}&pageSize=1",
                super_admin.pid
            ))
            .add_header(k, v)
            .await;
        let list: UserList = serde_json::from_str(&res.text()).unwrap();
        assert_eq!((list.total, list.data.len()), (1, 1));

        // Role filter + search together (both tables have a `name` column).
        let (k, v) = auth_header(&admin.token);
        let res = request
            .get(&format!(
                "/api/internal/users?roleId={}&search=ADMIN",
                super_admin.pid
            ))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200, "{}", res.text());
        let list: UserList = serde_json::from_str(&res.text()).unwrap();
        assert_eq!(list.total, 1);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn admin_creates_assigns_and_deactivates_a_user() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/users")
            .add_header(k, v)
            .json(&serde_json::json!({ "email": "new@example.com", "password": "short" }))
            .await;
        assert_eq!(res.status_code(), 400);

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post("/api/internal/users")
            .add_header(k, v)
            .json(&serde_json::json!({ "email": "new@example.com", "password": USER_PASSWORD }))
            .await;
        assert_eq!(res.status_code(), 200);
        let created: Created = serde_json::from_str(&res.text()).unwrap();
        let user = users::Model::find_by_pid(&ctx.db, &created.id)
            .await
            .unwrap();
        assert_eq!(user.name, "new");
        assert_eq!(
            user.roles(&ctx.db).await.unwrap()[0].key,
            roles::DEFAULT_ROLE
        );

        let super_admin = roles::Model::find_by_key(&ctx.db, roles::SUPER_ADMIN)
            .await
            .unwrap();
        let (k, v) = auth_header(&admin.token);
        let res = request
            .put(&format!("/api/internal/users/{}/roles", created.id))
            .add_header(k, v)
            .json(&serde_json::json!({ "roleIds": [super_admin.pid.to_string()] }))
            .await;
        assert_eq!(res.status_code(), 200);
        assert!(user.permissions(&ctx.db).await.unwrap().super_admin);

        let (k, v) = auth_header(&admin.token);
        let res = request
            .post(&format!("/api/internal/users/{}/deactivate", created.id))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 200);
        let res = prepare_data::login(&request, "new@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 401);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn admin_cannot_act_on_own_account() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let pid = admin.user.pid.to_string();
        for path in [format!("/api/internal/users/{pid}/deactivate")] {
            let (k, v) = auth_header(&admin.token);
            assert_eq!(
                request.post(&path).add_header(k, v).await.status_code(),
                400
            );
        }
        let (k, v) = auth_header(&admin.token);
        let res = request
            .delete(&format!("/api/internal/users/{pid}"))
            .add_header(k, v)
            .await;
        assert_eq!(res.status_code(), 400);
    })
    .await;
}

#[tokio::test]
#[serial]
async fn delete_archives_and_restore_brings_back() {
    request::<App, _, _>(|request, ctx| async move {
        let admin = prepare_data::init_admin(&request, &ctx).await;
        let target =
            prepare_data::init_user_login(&request, &ctx, "arsip@example.com", roles::DEFAULT_ROLE)
                .await;
        let id = target.user.pid.to_string();
        let call = |method: &str, path: String| {
            let (k, v) = auth_header(&admin.token);
            match method {
                "delete" => request.delete(&path).add_header(k, v),
                "get" => request.get(&path).add_header(k, v),
                _ => request.post(&path).add_header(k, v),
            }
        };

        // Purge needs an archived user first.
        assert_eq!(
            call("post", format!("/api/internal/users/{id}/purge"))
                .await
                .status_code(),
            400
        );

        assert_eq!(
            call("delete", format!("/api/internal/users/{id}"))
                .await
                .status_code(),
            200
        );
        // Hidden from the default list, shown with archived=true, counted apart.
        let list: UserList =
            serde_json::from_str(&call("get", "/api/internal/users".into()).await.text()).unwrap();
        assert!(list.data.iter().all(|u| u.email != "arsip@example.com"));
        let list: UserList = serde_json::from_str(
            &call("get", "/api/internal/users?archived=true".into())
                .await
                .text(),
        )
        .unwrap();
        assert_eq!(list.total, 1);
        assert!(list.data[0].archived_at.is_some());
        let summary: serde_json::Value = serde_json::from_str(
            &call("get", "/api/internal/users/summary".into())
                .await
                .text(),
        )
        .unwrap();
        assert_eq!(summary["archived"], 1);

        // No sign-in, and the open session is gone.
        let res = prepare_data::login(&request, "arsip@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 401);
        let (k, v) = auth_header(&target.token);
        assert_eq!(
            request
                .get("/api/internal/me/profile")
                .add_header(k, v)
                .await
                .status_code(),
            401
        );

        assert_eq!(
            call("post", format!("/api/internal/users/{id}/restore"))
                .await
                .status_code(),
            200
        );
        let res = prepare_data::login(&request, "arsip@example.com", USER_PASSWORD).await;
        assert_eq!(res.status_code(), 200);

        assert_eq!(
            call("delete", format!("/api/internal/users/{id}"))
                .await
                .status_code(),
            200
        );
        assert_eq!(
            call("post", format!("/api/internal/users/{id}/purge"))
                .await
                .status_code(),
            200
        );
        assert!(users::Model::find_by_pid(&ctx.db, &id).await.is_err());
    })
    .await;
}
