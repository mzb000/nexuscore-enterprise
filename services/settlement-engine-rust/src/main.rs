use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::net::SocketAddr;
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, Level};
use tracing_subscriber::FmtSubscriber;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SettlementRecord {
    pub id: Uuid,
    pub order_id: Uuid,
    pub vendor_id: String,
    pub amount: f64,
    pub currency: String,
    pub previous_hash: String,
    pub record_hash: String,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct SettleTransactionRequest {
    pub order_id: Uuid,
    pub vendor_id: String,
    pub amount: f64,
    pub currency: String,
}

#[derive(Clone)]
pub struct AppState {
    pub ledger: Arc<RwLock<Vec<SettlementRecord>>>,
    pub last_hash: Arc<RwLock<String>>,
}

#[tokio::main]
async fn main() {
    let subscriber = FmtSubscriber::builder()
        .with_max_level(Level::INFO)
        .finish();
    tracing::subscriber::set_global_default(subscriber).unwrap();

    info!("Starting NexusCore Rust High-Throughput Settlement Engine...");

    let state = AppState {
        ledger: Arc::new(RwLock::new(Vec::new())),
        last_hash: Arc::new(RwLock::new("0000000000000000000000000000000000000000000000000000000000000000".to_string())),
    };

    let app = Router::new()
        .route("/health", get(health_check))
        .route("/api/v1/settlements", post(settle_transaction))
        .route("/api/v1/settlements", get(list_settlements))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], 8085));
    info!("Rust Settlement Engine listening on {}", addr);
    
    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn health_check() -> impl IntoResponse {
    (StatusCode::OK, Json(serde_json::json!({
        "status": "healthy",
        "service": "settlement-engine-rust",
        "concurrency_runtime": "Tokio Async"
    })))
}

async fn settle_transaction(
    State(state): State<AppState>,
    Json(payload): Json<SettleTransactionRequest>,
) -> Result<Json<SettlementRecord>, StatusCode> {
    if payload.amount <= 0.0 {
        return Err(StatusCode::BAD_REQUEST);
    }

    let record_id = Uuid::new_v4();
    let now = Utc::now();

    let mut last_hash_lock = state.last_hash.write().await;
    let prev_hash = last_hash_lock.clone();

    let computed_hash = compute_record_hash(
        record_id,
        payload.order_id,
        &payload.vendor_id,
        payload.amount,
        &payload.currency,
        &prev_hash,
        now,
    );
    *last_hash_lock = computed_hash.clone();

    let record = SettlementRecord {
        id: record_id,
        order_id: payload.order_id,
        vendor_id: payload.vendor_id,
        amount: payload.amount,
        currency: payload.currency,
        previous_hash: prev_hash,
        record_hash: computed_hash,
        timestamp: now,
    };

    let mut ledger_lock = state.ledger.write().await;
    ledger_lock.push(record.clone());

    info!(
        "Settled transaction: id={}, amount={}, hash={}",
        record.id, record.amount, record.record_hash
    );

    Ok(Json(record))
}

async fn list_settlements(State(state): State<AppState>) -> Json<Vec<SettlementRecord>> {
    let ledger_lock = state.ledger.read().await;
    Json(ledger_lock.clone())
}

fn compute_record_hash(
    record_id: Uuid,
    order_id: Uuid,
    vendor_id: &str,
    amount: f64,
    currency: &str,
    prev_hash: &str,
    timestamp: DateTime<Utc>,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(record_id.as_bytes());
    hasher.update(order_id.as_bytes());
    // Variable-length fields are length-prefixed so that ("ab", "c") and ("a", "bc") differ
    for field in [vendor_id, currency] {
        hasher.update((field.len() as u64).to_le_bytes());
        hasher.update(field.as_bytes());
    }
    hasher.update(amount.to_le_bytes());
    hasher.update(prev_hash.as_bytes());
    hasher.update(timestamp.to_rfc3339().as_bytes());
    hex::encode(hasher.finalize())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn settle_rejects_non_positive_amount() {
        let state = AppState {
            ledger: Arc::new(RwLock::new(Vec::new())),
            last_hash: Arc::new(RwLock::new("0".repeat(64))),
        };
        let req = SettleTransactionRequest {
            order_id: Uuid::new_v4(),
            vendor_id: "vendor-1".to_string(),
            amount: 0.0,
            currency: "USD".to_string(),
        };

        let result = settle_transaction(State(state), Json(req)).await;
        assert_eq!(result.unwrap_err(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn settle_links_cryptographic_hash_chain() {
        let genesis = "0".repeat(64);
        let state = AppState {
            ledger: Arc::new(RwLock::new(Vec::new())),
            last_hash: Arc::new(RwLock::new(genesis.clone())),
        };

        let first = settle_transaction(
            State(state.clone()),
            Json(SettleTransactionRequest {
                order_id: Uuid::new_v4(),
                vendor_id: "vendor-1".to_string(),
                amount: 100.0,
                currency: "USD".to_string(),
            }),
        )
        .await
        .unwrap()
        .0;

        let second = settle_transaction(
            State(state.clone()),
            Json(SettleTransactionRequest {
                order_id: Uuid::new_v4(),
                vendor_id: "vendor-2".to_string(),
                amount: 250.5,
                currency: "USD".to_string(),
            }),
        )
        .await
        .unwrap()
        .0;

        assert_eq!(first.previous_hash, genesis);
        assert_eq!(second.previous_hash, first.record_hash);
        assert_eq!(first.record_hash.len(), 64);
        assert_eq!(state.ledger.read().await.len(), 2);
    }

    #[test]
    fn record_hash_covers_every_business_field() {
        let (id, order, now) = (Uuid::new_v4(), Uuid::new_v4(), Utc::now());
        let hash = |vendor: &str, amount: f64, currency: &str| {
            compute_record_hash(id, order, vendor, amount, currency, "prev", now)
        };
        let original = hash("vendor-1", 100.0, "USD");
        assert_eq!(original, hash("vendor-1", 100.0, "USD"));
        assert_ne!(original, hash("vendor-1", 100.0, "PKR"));
        assert_ne!(original, hash("vendor-1", 101.0, "USD"));
        assert_ne!(original, hash("vendor-2", 100.0, "USD"));
    }
}
