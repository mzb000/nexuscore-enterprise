from src.domain.models.product import Product, ProductVariant


def test_create_product_and_total_stock() -> None:
    variants = [
        ProductVariant(sku="NX-Q1-16", name="16GB RAM", price=1999.0, stock_quantity=7),
        ProductVariant(sku="NX-Q1-64", name="64GB RAM", price=2499.0, stock_quantity=5),
    ]
    product = Product.create(
        title="Nexus Quantum X1",
        slug="nexus-quantum-x1",
        description="Neural workstation",
        category="Computing",
        tags=["laptop", "workstation"],
        base_price=1999.0,
        variants=variants,
    )

    assert product.id
    assert product.is_active is True
    assert product.total_stock() == 12
    assert product.created_at <= product.updated_at
