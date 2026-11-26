use loco_rs::{bgworker::BackgroundWorker, testing::prelude::*};
use serde_json::json;
use serial_test::serial;
use starter::{
    app::App,
    mailers::account::Template,
    workers::outbound_mail::{Worker, WorkerArgs},
};

#[tokio::test]
#[serial]
async fn the_worker_renders_and_sends_the_email() {
    let boot = boot_test::<App>().await.unwrap();
    let ctx = &boot.app_context;

    // Tests run workers in ForegroundBlocking mode: this sends right away.
    Worker::perform_later(
        ctx,
        WorkerArgs {
            template: Template::Invite,
            to: "someone@example.com".into(),
            locals: json!({ "name": "Someone", "link": "http://x/accept-invite?token=t", "valid_days": 7 }),
        },
    )
    .await
    .unwrap();

    let deliveries = ctx.mailer.as_ref().unwrap().deliveries();
    assert_eq!(deliveries.count, 1);
    let message = &deliveries.messages[0];
    assert!(
        message.contains("Undangan bergabung ke Starter Admin"),
        "{message}"
    );
    // The body is quoted-printable ("=" becomes "=3D"), so match the part without "=".
    assert!(message.contains("accept-invite"));
}
