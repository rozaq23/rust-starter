//! Moves Media files kept in the other storage (server disk or S3) to the active one,
//! in the background: a large library takes longer than a request may.

use loco_rs::prelude::*;
use serde::{Deserialize, Serialize};

use crate::models::medias;

pub struct Worker {
    pub ctx: AppContext,
}

#[derive(Deserialize, Debug, Serialize)]
pub struct WorkerArgs {}

#[async_trait]
impl BackgroundWorker<WorkerArgs> for Worker {
    fn build(ctx: &AppContext) -> Self {
        Self { ctx: ctx.clone() }
    }

    fn class_name() -> String {
        "MediaMigrate".to_string()
    }

    async fn perform(&self, _args: WorkerArgs) -> Result<()> {
        let moved = medias::Model::move_to_active(&self.ctx).await?;
        tracing::info!(moved, "media files moved to the active storage");
        Ok(())
    }
}
