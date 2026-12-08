package domain

import "testing"

func TestNewOrderValidationAndTotal(t *testing.T) {
	items := []OrderItem{
		{ProductID: "p1", SKU: "NX-Q1", Quantity: 2, UnitPrice: 125.50},
		{ProductID: "p2", SKU: "AU-NC", Quantity: 1, UnitPrice: 49.00},
	}

	order, err := NewOrder("cust-1", "USD", "idem-1", items)
	if err != nil {
		t.Fatalf("expected valid order, got error: %v", err)
	}
	if order.TotalAmount != 300.00 {
		t.Fatalf("expected total 300.00, got %.2f", order.TotalAmount)
	}
	if order.Status != StatusPending {
		t.Fatalf("expected PENDING status, got %s", order.Status)
	}

	if _, err := NewOrder("", "USD", "idem-2", items); err == nil {
		t.Fatal("expected error for empty customer ID")
	}
	if _, err := NewOrder("cust-1", "USD", "idem-3", nil); err != ErrEmptyOrderItems {
		t.Fatalf("expected ErrEmptyOrderItems, got %v", err)
	}
}

func TestOrderStateTransitions(t *testing.T) {
	order, err := NewOrder("cust-1", "USD", "idem-4", []OrderItem{
		{ProductID: "p1", SKU: "NX-Q1", Quantity: 1, UnitPrice: 99.0},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if err := order.TransitionTo(StatusConfirmed, ""); err != ErrInvalidStateChange {
		t.Fatalf("expected ErrInvalidStateChange skipping states, got %v", err)
	}
	if err := order.TransitionTo(StatusStockReserved, ""); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := order.TransitionTo(StatusPaymentAuthorized, ""); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := order.TransitionTo(StatusConfirmed, ""); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if err := order.TransitionTo(StatusCancelled, "late cancel"); err == nil {
		t.Fatal("expected error cancelling confirmed order directly")
	}
}
