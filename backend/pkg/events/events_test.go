package events

import (
	"context"
	"sync"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestConsumerConcurrentNoDuplicateAndReplay(t *testing.T) {
	db := openEventTestDB(t)
	publisher := NewPublisher(db)
	ctx := context.Background()
	for i := 0; i < 20; i++ {
		if err := publisher.Publish(ctx, Event{Type: TypeAnalysisCompleted, Payload: map[string]any{"n": i}}); err != nil {
			t.Fatalf("publish %d: %v", i, err)
		}
	}

	consumer := NewConsumer(db)
	seen := make(map[uint64]int)
	var mu sync.Mutex
	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				n, err := consumer.ConsumeBatch(ctx, "test.subscriber", 3, func(ctx context.Context, events []Event) error {
					mu.Lock()
					defer mu.Unlock()
					for _, event := range events {
						seen[event.ID]++
					}
					return nil
				})
				if err != nil {
					t.Errorf("consume: %v", err)
					return
				}
				if n == 0 {
					return
				}
			}
		}()
	}
	wg.Wait()

	if len(seen) != 20 {
		t.Fatalf("seen %d events, want 20", len(seen))
	}
	for id, count := range seen {
		if count != 1 {
			t.Fatalf("event %d seen %d times, want once", id, count)
		}
	}

	if err := consumer.ResetCursor(ctx, "test.subscriber", 10); err != nil {
		t.Fatalf("reset cursor: %v", err)
	}
	replayed := 0
	n, err := consumer.ConsumeBatch(ctx, "test.subscriber", 100, func(ctx context.Context, events []Event) error {
		replayed = len(events)
		return nil
	})
	if err != nil {
		t.Fatalf("consume replay: %v", err)
	}
	if n != 10 || replayed != 10 {
		t.Fatalf("replay count = (%d,%d), want 10", n, replayed)
	}
}

func openEventTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:events?mode=memory&cache=shared"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	mustExecEventTest(t, db, `CREATE TABLE platform_events (
		id integer primary key autoincrement,
		type text not null,
		payload text not null default '{}',
		created_at datetime
	)`)
	mustExecEventTest(t, db, `CREATE TABLE event_subscriptions (
		id text primary key,
		subscriber_id text not null unique,
		last_event_id integer not null default 0,
		last_claimed_at datetime,
		created_at datetime,
		updated_at datetime
	)`)
	return db
}

func mustExecEventTest(t *testing.T, db *gorm.DB, sql string) {
	t.Helper()
	if err := db.Exec(sql).Error; err != nil {
		t.Fatalf("exec %q: %v", sql, err)
	}
}
