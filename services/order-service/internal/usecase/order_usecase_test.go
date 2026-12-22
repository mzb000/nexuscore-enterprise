package usecase

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/nexuscore/order-service/internal/domain"
)

type fakeRepo struct {
	mu     sync.Mutex
	orders map[uuid.UUID]domain.Order
}

func (r *fakeRepo) Save(_ context.Context, o *domain.Order) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.orders[o.ID] = *o
	return nil
}

func (r *fakeRepo) Update(ctx context.Context, o *domain.Order) error {
	return r.Save(ctx, o)
}

func (r *fakeRepo) FindByID(_ context.Context, id uuid.UUID) (*domain.Order, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if o, ok := r.orders[id]; ok {
		return &o, nil
	}
	return nil, nil
}

func (r *fakeRepo) FindByIdempotencyKey(_ context.Context, key string) (*domain.Order, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, o := range r.orders {
		if o.IdempotencyKey == key {
			return &o, nil
		}
	}
	return nil, nil
}

type fakeLock struct{ mu sync.Mutex }

func (l *fakeLock) Lock(context.Context, string) (func(context.Context) error, error) {
	l.mu.Lock()
	return func(context.Context) error { l.mu.Unlock(); return nil }, nil
}

type fakePublisher struct {
	mu     sync.Mutex
	topics []string
}

func (p *fakePublisher) PublishEvent(_ context.Context, topic, _ string, _ []byte) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.topics = append(p.topics, topic)
	return nil
}

func newTestUseCase() (*OrderUseCase, *fakeRepo, *fakePublisher, *WorkerPool) {
	repo := &fakeRepo{orders: map[uuid.UUID]domain.Order{}}
	publisher := &fakePublisher{}
	pool := NewWorkerPool(1, 10, discardLogger())
	pool.Start()
	return NewOrderUseCase(repo, &fakeLock{}, publisher, pool, "test.events", discardLogger()), repo, publisher, pool
}

func orderInput(customer, key string) CreateOrderInput {
	return CreateOrderInput{
		CustomerID:     customer,
		Currency:       "USD",
		IdempotencyKey: key,
		Items:          []domain.OrderItem{{ProductID: "p1", SKU: "NX-Q1", Quantity: 1, UnitPrice: 10}},
	}
}

func TestCreateOrderConfirmsAndPublishesToConfiguredTopic(t *testing.T) {
	uc, repo, publisher, pool := newTestUseCase()

	order, err := uc.CreateOrder(context.Background(), orderInput("cust-1", ""))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	pool.Stop()

	if repo.orders[order.ID].Status != domain.StatusConfirmed {
		t.Fatalf("expected persisted order to be CONFIRMED, got %s", repo.orders[order.ID].Status)
	}
	if len(publisher.topics) != 1 || publisher.topics[0] != "test.events" {
		t.Fatalf("expected one event on test.events, got %v", publisher.topics)
	}
}

func TestCreateOrderPublishesInlineWhenPoolRejectsJob(t *testing.T) {
	uc, _, publisher, pool := newTestUseCase()
	pool.Stop()

	if _, err := uc.CreateOrder(context.Background(), orderInput("cust-1", "")); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(publisher.topics) != 1 {
		t.Fatalf("expected the event to be published inline, got %v", publisher.topics)
	}
}

func TestCreateOrderIsIdempotentUnderConcurrency(t *testing.T) {
	uc, repo, _, pool := newTestUseCase()
	defer pool.Stop()

	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := uc.CreateOrder(context.Background(), orderInput("cust-1", "key-1")); err != nil {
				t.Errorf("unexpected error: %v", err)
			}
		}()
	}
	wg.Wait()

	if len(repo.orders) != 1 {
		t.Fatalf("expected a single order for one idempotency key, got %d", len(repo.orders))
	}
}

func TestCreateOrderDoesNotLeakOrdersAcrossCustomers(t *testing.T) {
	uc, _, _, pool := newTestUseCase()
	defer pool.Stop()

	if _, err := uc.CreateOrder(context.Background(), orderInput("cust-1", "key-1")); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	_, err := uc.CreateOrder(context.Background(), orderInput("cust-2", "key-1"))
	if !errors.Is(err, domain.ErrIdempotencyKeyConflict) {
		t.Fatalf("expected ErrIdempotencyKeyConflict, got %v", err)
	}
}

func TestSagaCompensatesAfterCallerCancels(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	var compensationErr error

	saga := NewSagaOrchestrator(discardLogger())
	saga.AddStep(SagaStep{
		Name:    "Reserve",
		Execute: func(context.Context) error { return nil },
		Compensate: func(cCtx context.Context) error {
			compensationErr = cCtx.Err()
			return nil
		},
	}).AddStep(SagaStep{
		Name:    "Pay",
		Execute: func(context.Context) error { cancel(); return ctx.Err() },
	})

	if err := saga.Execute(ctx); err == nil {
		t.Fatal("expected the saga to fail")
	}
	if compensationErr != nil {
		t.Fatalf("compensation ran with a dead context: %v", compensationErr)
	}
}
