package adapter

import (
	"context"
	"io"
	"log/slog"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/nexuscore/order-service/internal/domain"
	"github.com/segmentio/kafka-go"
)

// These tests need real backing services and are skipped unless the variables
// below are set. CI starts PostgreSQL and Kafka from deploy/docker-compose.yml.

func TestPostgresSavesManyOrdersWithoutIdempotencyKey(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("TEST_DATABASE_URL is not set")
	}
	ctx := context.Background()
	repo, err := NewPostgresOrderRepository(ctx, dsn)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	defer repo.Close()

	for i := 0; i < 2; i++ {
		order, err := domain.NewOrder("cust-1", "USD", "", []domain.OrderItem{
			{ProductID: "p1", SKU: "NX-Q1", Quantity: 2, UnitPrice: 12.5},
		})
		if err != nil {
			t.Fatal(err)
		}
		if err := repo.Save(ctx, order); err != nil {
			t.Fatalf("save order %d: %v", i+1, err)
		}
		found, err := repo.FindByID(ctx, order.ID)
		if err != nil || found == nil {
			t.Fatalf("reload order %d: %v, %v", i+1, found, err)
		}
		if found.TotalAmount != 25 || found.IdempotencyKey != "" {
			t.Fatalf("unexpected reloaded order: %+v", found)
		}
	}
}

func TestKafkaPublishEventDeliversMessage(t *testing.T) {
	brokers := os.Getenv("TEST_KAFKA_BROKERS")
	if brokers == "" {
		t.Skip("TEST_KAFKA_BROKERS is not set")
	}
	addrs := strings.Split(brokers, ",")
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	k := NewKafkaAdapter(addrs, slog.New(slog.NewTextHandler(io.Discard, nil)))
	defer k.Close()

	const topic = "nexus.order.events.test"
	// The first write can race with automatic topic creation, so retry it.
	var err error
	for ctx.Err() == nil {
		if err = k.PublishEvent(ctx, topic, "order-1", []byte(`{"ok":true}`)); err == nil {
			break
		}
		time.Sleep(time.Second)
	}
	if err != nil {
		t.Fatalf("publish: %v", err)
	}

	reader := kafka.NewReader(kafka.ReaderConfig{Brokers: addrs, Topic: topic, MaxWait: time.Second})
	defer reader.Close()
	msg, err := reader.ReadMessage(ctx)
	if err != nil {
		t.Fatalf("read back: %v", err)
	}
	if string(msg.Key) != "order-1" || string(msg.Value) != `{"ok":true}` {
		t.Fatalf("unexpected message: %s=%s", msg.Key, msg.Value)
	}
}
