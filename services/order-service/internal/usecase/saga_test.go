package usecase

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"
)

func TestSagaOrchestratorSuccessAndRollback(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	var events []string

	saga := NewSagaOrchestrator(logger)
	saga.AddStep(SagaStep{
		Name: "Step1",
		Execute: func(ctx context.Context) error {
			events = append(events, "exec-1")
			return nil
		},
		Compensate: func(ctx context.Context) error {
			events = append(events, "comp-1")
			return nil
		},
	}).AddStep(SagaStep{
		Name: "Step2",
		Execute: func(ctx context.Context) error {
			events = append(events, "exec-2")
			return errors.New("payment declined")
		},
		Compensate: func(ctx context.Context) error {
			events = append(events, "comp-2")
			return nil
		},
	})

	err := saga.Execute(context.Background())
	if err == nil {
		t.Fatal("expected saga error when step 2 fails")
	}
	if len(events) != 3 || events[0] != "exec-1" || events[1] != "exec-2" || events[2] != "comp-1" {
		t.Fatalf("unexpected saga execution sequence: %v", events)
	}
}
