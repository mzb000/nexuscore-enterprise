import pytest
from fastapi.testclient import TestClient

from src.application.use_cases.manage_products import ManageProductsUseCase
from src.application.use_cases.search_products import SearchProductsUseCase
from src.core.config import Settings
from src.domain.exceptions.catalog_exceptions import SearchUnavailableException
from src.main import app
from src.presentation.rest.v1.product_router import get_manage_use_case, get_search_use_case

PRODUCT = {
    "title": "Nexus Quantum X1",
    "slug": "nexus-quantum-x1",
    "description": "Neural workstation",
    "category": "Computing",
    "base_price": 1999.0,
    "variants": [{"sku": "NX-Q1-16", "name": "16GB RAM", "price": 1999.0, "stock_quantity": 7}],
}


class FakeRepository:
    def __init__(self):
        self.products = {}

    async def get_by_id(self, product_id):
        return self.products.get(product_id)

    async def get_by_slug(self, slug):
        return next((p for p in self.products.values() if p.slug == slug), None)

    async def create(self, product):
        self.products[product.id] = product
        return product

    async def list_products(self, skip=0, limit=20):
        return list(self.products.values())[skip : skip + limit]


class FakeIndexer:
    def __init__(self):
        self.down = False
        self.indexed = []

    async def index_product(self, product):
        self.indexed.append(product)

    async def search(self, **_):
        if self.down:
            raise SearchUnavailableException()
        return {"total": len(self.indexed), "items": [{"slug": p.slug} for p in self.indexed]}


@pytest.fixture
def indexer():
    return FakeIndexer()


@pytest.fixture
def client(indexer):
    repository = FakeRepository()
    app.dependency_overrides[get_manage_use_case] = lambda: ManageProductsUseCase(repository, indexer)
    app.dependency_overrides[get_search_use_case] = lambda: SearchProductsUseCase(indexer)
    # Not used as a context manager, so the lifespan does not connect to MongoDB.
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_create_then_get_and_list(client):
    created = client.post("/api/v1/products", json=PRODUCT)
    assert created.status_code == 201
    assert created.json()["total_stock"] == 7

    product_id = created.json()["id"]
    assert client.get(f"/api/v1/products/{product_id}").json()["slug"] == PRODUCT["slug"]
    assert len(client.get("/api/v1/products").json()) == 1


def test_duplicate_slug_returns_409_problem_details(client):
    client.post("/api/v1/products", json=PRODUCT)
    response = client.post("/api/v1/products", json=PRODUCT)
    assert response.status_code == 409
    assert response.headers["content-type"] == "application/problem+json"
    assert response.json()["title"] == "DUPLICATE_SLUG"


def test_unknown_product_returns_404(client):
    assert client.get("/api/v1/products/missing").status_code == 404


@pytest.mark.parametrize("field,value", [("slug", "Not A Slug"), ("base_price", -1), ("title", "x")])
def test_invalid_product_returns_422(client, field, value):
    assert client.post("/api/v1/products", json={**PRODUCT, field: value}).status_code == 422


def test_search_outage_is_not_reported_as_empty_result(client, indexer):
    client.post("/api/v1/products", json=PRODUCT)
    assert client.get("/api/v1/products/search", params={"q": "nexus"}).json()["total_hits"] == 1

    indexer.down = True
    assert client.get("/api/v1/products/search", params={"q": "nexus"}).status_code == 503


@pytest.mark.parametrize("limit", [-1, 0, 101])
def test_graphql_rejects_out_of_range_limit(client, limit):
    response = client.post("/graphql", json={"query": f"{{ products(limit: {limit}) {{ id }} }}"})
    assert "limit between 1 and 100" in response.json()["errors"][0]["message"]


def test_allowed_origins_accepts_the_env_example_format(monkeypatch):
    monkeypatch.setenv("ALLOWED_ORIGINS", "http://localhost:3000, http://localhost:4000")
    assert Settings(_env_file=None).ALLOWED_ORIGINS == ["http://localhost:3000", "http://localhost:4000"]
    assert Settings(_env_file=".env.example").ALLOWED_ORIGINS[0] == "http://localhost:3000"
