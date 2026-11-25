use loco_rs::prelude::*;

use crate::models::{
    roles,
    users::{self, RegisterParams},
};

pub struct UserCreate;
#[async_trait]
impl Task for UserCreate {
    fn task(&self) -> TaskInfo {
        TaskInfo {
            name: "user:create".to_string(),
            detail: "Create a user with a role (default `employee`). Use it to make the first admin.\nUsage:\ncargo loco task user:create email:admin@example.com name:\"Admin\" password:\"securepassword\" role:super_admin".to_string(),
        }
    }
    async fn run(&self, app_context: &AppContext, vars: &task::Vars) -> Result<()> {
        let arg = |name: &str| {
            vars.cli_arg(name)
                .map_err(|_| Error::string(&format!("{name} is mandatory")))
        };
        let params = RegisterParams {
            email: arg("email")?.to_owned(),
            name: arg("name")?.to_owned(),
            password: arg("password")?.to_owned(),
        };
        let role_key = vars.cli_arg("role").unwrap_or(roles::DEFAULT_ROLE);

        let role = roles::Model::find_by_key(&app_context.db, role_key)
            .await
            .map_err(|_| Error::string(&format!("role `{role_key}` does not exist")))?;
        let user = users::Model::create_with_password(&app_context.db, &params)
            .await
            .map_err(|err| Error::string(&format!("Failed to create user. err: {err}")))?;
        user.set_roles(&app_context.db, &[role.id]).await?;

        tracing::info!(
            user_pid = user.pid.to_string(),
            role = role_key,
            "user created via task"
        );
        println!(
            "User created: {} <{}> with role `{}`",
            user.name, user.email, role.key
        );
        Ok(())
    }
}
