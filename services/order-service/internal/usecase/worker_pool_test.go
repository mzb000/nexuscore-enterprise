package usecase

import (
	"context"
	"io"
	"log/slog"
	"sync/atomic"
	"testing"
	"time"
)

func discardLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

func TestWorkerPoolStopDrainsQueuedJobs(t *testing.T) {
	pool := NewWorkerPool(1, 100, discardLogger())
	pool.Start()

	var completed atomic.Int32
	for i := 0; i < 50; i++ {
		if !pool.Submit(func(context.Context) {
			time.Sleep(time.Millisecond)
			completed.Add(1)
		}) {
			t.Fatalf("job %d was rejected", i)
		}
	}
	pool.Stop()

	if got := completed.Load(); got != 50 {
		t.Fatalf("expected all 50 queued jobs to finish, got %d", got)
	}
	if pool.Submit(func(context.Context) {}) {
		t.Fatal("expected a stopped pool to reject jobs")
	}
}
