use async_trait::async_trait;
use loco_rs::{
    app::{AppContext, Hooks, Initializer},
    bgworker::{BackgroundWorker, Queue},
    boot::{create_app, BootResult, StartMode},
    config::Config,
    controller::AppRoutes,
    db::{self, truncate_table},
    environment::Environment,
    storage::{self, Storage},
    task::Tasks,
    Result,
};
use migration::Migrator;
use sea_orm::{ColumnTrait, EntityTrait, QueryFilter};
use std::path::Path;

#[allow(unused_imports)]
use crate::{
    controllers,
    models::_entities::{
        announcements, api_keys, app_settings, audit_logs, medias, notifications, roles, sessions,
        user_roles, users,
    },
    tasks,
    workers::downloader::DownloadWorker,
};

pub struct App;
#[async_trait]
impl Hooks for App {
    fn app_name() -> &'static str {
        env!("CARGO_CRATE_NAME")
    }

    fn app_version() -> String {
        format!(
            "{} ({})",
            env!("CARGO_PKG_VERSION"),
            option_env!("BUILD_SHA")
                .or(option_env!("GITHUB_SHA"))
                .unwrap_or("dev")
        )
    }

    async fn boot(
        mode: StartMode,
        environment: &Environment,
        config: Config,
    ) -> Result<BootResult> {
        create_app::<Self, Migrator>(mode, environment, config).await
    }

    /// Uploaded files (avatars) live under `storage/` on disk; tests keep them in memory.
    async fn after_context(ctx: AppContext) -> Result<AppContext> {
        let driver = if ctx.environment == Environment::Test {
            storage::drivers::mem::new()
        } else {
            storage::drivers::local::new_with_prefix("storage")
                .map_err(|e| loco_rs::Error::Any(e.into()))?
        };
        let mut ctx = ctx;
        ctx.storage = Storage::single(driver).into();
        Ok(ctx)
    }

    async fn initializers(_ctx: &AppContext) -> Result<Vec<Box<dyn Initializer>>> {
        Ok(vec![])
    }

    /// API keys turn into access tokens before any handler runs.
    async fn after_routes(router: axum::Router, ctx: &AppContext) -> Result<axum::Router> {
        Ok(router.layer(axum::middleware::from_fn_with_state(
            ctx.clone(),
            controllers::access::api_key_auth,
        )))
    }

    fn routes(ctx: &AppContext) -> AppRoutes {
        let routes = AppRoutes::with_default_routes() // controller routes below
            .add_route(controllers::api_keys::routes())
            .add_route(controllers::v1_users::routes())
            .add_route(controllers::announcements::routes())
            .add_route(controllers::notifications::routes())
            .add_route(controllers::notify::routes())
            .add_route(controllers::media::routes())
            .add_route(controllers::media::file_routes())
            .add_route(controllers::audit_logs::routes())
            .add_route(controllers::settings::routes())
            .add_route(controllers::permissions::routes())
            .add_route(controllers::roles::routes())
            .add_route(controllers::users::routes())
            .add_route(controllers::me::routes())
            .add_route(controllers::auth::routes());
        // One-click sign-in on the login page: development and test only, never production.
        if controllers::dev::enabled(&ctx.environment) {
            routes.add_route(controllers::dev::routes())
        } else {
            routes
        }
    }
    async fn connect_workers(ctx: &AppContext, queue: &Queue) -> Result<()> {
        queue
            .register(crate::workers::media_migrate::Worker::build(ctx))
            .await?;
        queue
            .register(crate::workers::outbound_message::Worker::build(ctx))
            .await?;
        queue
            .register(crate::workers::outbound_mail::Worker::build(ctx))
            .await?;
        queue.register(DownloadWorker::build(ctx)).await?;
        Ok(())
    }

    #[allow(unused_variables)]
    fn register_tasks(tasks: &mut Tasks) {
        // tasks-inject (do not remove)
        tasks.register(tasks::user_create::UserCreate);
        tasks.register(tasks::user_delete::UserDelete);
    }
    async fn truncate(ctx: &AppContext) -> Result<()> {
        truncate_table(&ctx.db, user_roles::Entity).await?;
        truncate_table(&ctx.db, sessions::Entity).await?;
        truncate_table(&ctx.db, notifications::Entity).await?;
        truncate_table(&ctx.db, api_keys::Entity).await?;
        truncate_table(&ctx.db, users::Entity).await?;
        // Back to the catalog defaults (a stored policy such as required 2FA must not survive).
        truncate_table(&ctx.db, app_settings::Entity).await?;
        truncate_table(&ctx.db, audit_logs::Entity).await?;
        truncate_table(&ctx.db, medias::Entity).await?;
        truncate_table(&ctx.db, announcements::Entity).await?;
        // System roles (`super_admin`, `employee`) come from a migration and stay.
        roles::Entity::delete_many()
            .filter(roles::Column::IsSystem.eq(false))
            .exec(&ctx.db)
            .await?;
        Ok(())
    }
    /// `cargo loco db seed --reset`: demo users and roles from `src/fixtures/`.
    async fn seed(ctx: &AppContext, base: &Path) -> Result<()> {
        // Every fixture user shares a published password: never load them in production.
        if ctx.environment == Environment::Production {
            return Err(loco_rs::Error::string(
                "refusing to seed demo users (known password) in production",
            ));
        }
        let fixture = |name: &str| base.join(name).display().to_string();
        db::seed::<users::ActiveModel>(&ctx.db, &fixture("users.yaml")).await?;
        db::seed::<roles::ActiveModel>(&ctx.db, &fixture("roles.yaml")).await?;
        db::seed::<user_roles::ActiveModel>(&ctx.db, &fixture("user_roles.yaml")).await?;
        Ok(())
    }
}
