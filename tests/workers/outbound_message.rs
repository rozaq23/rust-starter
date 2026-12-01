use chrono::Utc;
use serde_json::json;
use starter::{models::notification_senders, workers::outbound_message};

fn sender(provider: &str, config: serde_json::Value, secret: &str) -> notification_senders::Model {
    notification_senders::Model {
        created_at: Utc::now().into(),
        updated_at: Utc::now().into(),
        id: 1,
        pid: uuid::Uuid::new_v4(),
        name: "x".into(),
        channel: if provider == "telegram" {
            "telegram"
        } else {
            "whatsapp"
        }
        .into(),
        provider: provider.into(),
        config,
        secret: secret.into(),
        personal: false,
        active: true,
    }
}

fn body_json(request: &reqwest::Request) -> serde_json::Value {
    serde_json::from_slice(request.body().unwrap().as_bytes().unwrap()).unwrap()
}

#[test]
fn telegram_topic_goes_in_message_thread_id() {
    let client = reqwest::Client::new();
    let bot = sender("telegram", json!({}), "123:abc");
    let request = outbound_message::request(&client, &bot, "-100200", Some("42"), "hai")
        .build()
        .unwrap();
    assert_eq!(
        request.url().as_str(),
        "https://api.telegram.org/bot123:abc/sendMessage"
    );
    assert_eq!(
        body_json(&request),
        json!({ "chat_id": "-100200", "text": "hai", "message_thread_id": 42 })
    );

    // Without a topic, no thread id; a self-hosted Bot API server is honoured.
    let local = sender(
        "telegram",
        json!({ "base_url": "http://bot.local/" }),
        "1:x",
    );
    let request = outbound_message::request(&client, &local, "5", None, "hai")
        .build()
        .unwrap();
    assert_eq!(
        request.url().as_str(),
        "http://bot.local/bot1:x/sendMessage"
    );
    assert_eq!(
        body_json(&request),
        json!({ "chat_id": "5", "text": "hai" })
    );
}

#[test]
fn gowa_turns_numbers_into_jids_and_sends_device() {
    let client = reqwest::Client::new();
    let gowa = sender(
        "gowa",
        json!({ "base_url": "http://gowa:3000/", "username": "admin", "device_id": "hp-1" }),
        "rahasia",
    );
    let request = outbound_message::request(&client, &gowa, "6281234567890", None, "hai")
        .build()
        .unwrap();
    assert_eq!(request.url().as_str(), "http://gowa:3000/send/message");
    assert_eq!(request.headers()["X-Device-Id"], "hp-1");
    assert!(request.headers()["authorization"]
        .to_str()
        .unwrap()
        .starts_with("Basic "));
    assert_eq!(
        body_json(&request),
        json!({ "phone": "6281234567890@s.whatsapp.net", "message": "hai" })
    );

    let open = sender("gowa", json!({ "base_url": "http://gowa:3000" }), "");
    let request = outbound_message::request(&client, &open, "120363@g.us", None, "hai")
        .build()
        .unwrap();
    assert!(request.headers().get("authorization").is_none());
    assert!(request.headers().get("X-Device-Id").is_none());
    assert_eq!(body_json(&request)["phone"], "120363@g.us");
}

#[test]
fn fonnte_status_false_is_refused() {
    assert!(outbound_message::is_refused(
        200,
        r#"{"status":false,"reason":"x"}"#
    ));
    assert!(outbound_message::is_refused(500, "oops"));
    assert!(!outbound_message::is_refused(200, r#"{"status":true}"#));
    assert!(!outbound_message::is_refused(200, r#"{"code":"SUCCESS"}"#));
}
