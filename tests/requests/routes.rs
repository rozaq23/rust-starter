use loco_rs::{app::Hooks, testing::prelude::*};
use serial_test::serial;
use starter::app::App;

/// Routes that live outside the two API surfaces on purpose: Loco's probes, media files at their
/// stable address, and the old file address that redirects there.
const OUTSIDE: &[&str] = &[
    "/_ping",
    "/_health",
    "/_readiness",
    "/files/",
    "/api/media/{id}/file",
];

/// Every endpoint is either for the SPA (`/api/internal/`) or for integrations (`/api/v1/`);
/// the API-key middleware relies on that split (see AGENTS.md, "API surfaces").
#[tokio::test]
#[serial]
async fn every_route_is_internal_or_public() {
    request::<App, _, _>(|_request, ctx| async move {
        let stray: Vec<String> = App::routes(&ctx)
            .collect()
            .into_iter()
            .map(|r| r.uri)
            .filter(|uri| {
                !uri.starts_with("/api/internal/")
                    && !uri.starts_with("/api/v1/")
                    && !OUTSIDE.iter().any(|o| uri.starts_with(o))
            })
            .collect();
        assert!(
            stray.is_empty(),
            "put SPA endpoints under api/internal/ and integration endpoints under api/v1/ \
             (AGENTS.md, \"API surfaces\"): {stray:?}"
        );
    })
    .await;
}
