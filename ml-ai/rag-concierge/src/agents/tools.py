from typing import Any, Dict, List, Optional
from src.embeddings import EmbeddingService
from src.vector_store import vector_store

embedding_svc = EmbeddingService()

# Seed vector store with initial catalog documentation
def seed_knowledge_base():
    docs = [
        ("p1", "Nexus Quantum X1 Laptop: Ultra-fast M3 processor, 64GB RAM, 2TB SSD, $2,499.00.", {"category": "electronics"}),
        ("p2", "Aura Noise-Cancelling Headphones: 40-hour battery life, spatial audio, $349.00.", {"category": "audio"}),
        ("p3", "Nexus Return Policy: 30-day money-back guarantee with free return shipping on all items.", {"category": "policy"}),
        ("p4", "Warranty & Support: 2-year comprehensive international warranty covering hardware defects.", {"category": "policy"}),
    ]
    for doc_id, text, meta in docs:
        vec = embedding_svc.encode_one(text)
        vector_store.upsert(doc_id, text, vec, meta)

seed_knowledge_base()

def tool_search_catalog(query: str, top_k: int = 3) -> List[Dict[str, Any]]:
    """Searches the product catalog and return policy using semantic vector similarity."""
    q_vec = embedding_svc.encode_one(query)
    results = vector_store.search(q_vec, top_k=top_k)
    return results

def tool_track_order(order_id: Optional[str]) -> str:
    """Answers an order question. There is no order lookup yet, so it never invents a status."""
    if order_id is None:
        return "Please share your order number, for example ORD-12345."
    return f"I cannot look up order {order_id}: this demo is not connected to the order service yet."
