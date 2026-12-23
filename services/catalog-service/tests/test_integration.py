"""Runs against real MongoDB and Elasticsearch (docker compose up -d mongodb elasticsearch)."""

import os
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from src.main import app

pytestmark = pytest.mark.skipif(
    not os.getenv("RUN_INTEGRATION_TESTS"), reason="set RUN_INTEGRATION_TESTS=1 to run"
)


def _product(slug: str) -> dict:
    return {
        "title": f"Quantum {slug}",
        "slug": slug,
        "description": "A very fast laptop",
        "category": "Computing",
        "base_price": 10,
    }


def test_created_product_is_searchable():
    slug = f"laptop-{uuid.uuid4().hex[:12]}"
    with TestClient(app) as client:
        assert client.post("/api/v1/products", json=_product(slug)).status_code == 201

        # Elasticsearch makes new documents searchable after about one second.
        for _ in range(20):
            response = client.get("/api/v1/products/search", params={"q": slug, "category": "Computing"})
            assert response.status_code == 200, response.text
            if any(hit["slug"] == slug for hit in response.json()["hits"]):
                return
            time.sleep(0.5)
    pytest.fail("created product never appeared in search results")


def test_concurrent_creates_with_one_slug_never_return_500():
    slug = f"race-{uuid.uuid4().hex[:12]}"
    with TestClient(app) as client, ThreadPoolExecutor(8) as pool:
        codes = list(pool.map(lambda _: client.post("/api/v1/products", json=_product(slug)).status_code, range(8)))
    assert sorted(codes) == [201] + [409] * 7
