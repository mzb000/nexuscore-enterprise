# NexusCore AI Concierge

A small LangGraph pipeline: input guardrails → intent routing → vector retrieval → templated answer → output redaction.

**What it does today**

- Blocks common prompt-injection phrases and redacts secrets with deterministic rules.
- Searches four seeded documents by cosine similarity in an in-memory store. Embeddings come from
  `sentence-transformers`; if the model cannot be loaded it falls back to keyword vectors.
- Exposes `POST /v1/chat/completions`, `POST /v1/vector/search` and `GET /health`.

**What it does not do yet**

- It does not call an LLM: answers are built from a template around the retrieved text.
- It does not use Qdrant or Elasticsearch, and it cannot look up real orders.

## Run

```bash
pip install -e ".[dev]"
uvicorn src.main:app --port 8001 --reload
pytest
```
