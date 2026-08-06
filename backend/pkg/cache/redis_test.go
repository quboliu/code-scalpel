package cache

import (
	"context"
	"errors"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"

	"github.com/quboliu/code-scalpel/backend/internal/config"
)

// liveClient returns a Client wired against a real Redis if REDIS_TEST_ENDPOINT
// is set. Otherwise the test is skipped — production CI may run a sidecar
// container and export the env var to opt into integration coverage.
//
// task 202605240923-m1-T4: testing miniredis was infeasible because the build
// environment cannot reach proxy.golang.org to pull the module; we instead
// gate live Redis tests behind an explicit env var.
func liveClient(t *testing.T) *Client {
	t.Helper()
	endpoint := os.Getenv("REDIS_TEST_ENDPOINT")
	if endpoint == "" {
		t.Skip("REDIS_TEST_ENDPOINT not set; skipping live Redis integration test")
	}
	client, err := NewClient(config.RedisConfig{
		Endpoint:     endpoint,
		PoolSize:     4,
		MinIdleConns: 1,
		DialTimeout:  2 * time.Second,
		ReadTimeout:  2 * time.Second,
		WriteTimeout: 2 * time.Second,
		TTLJitterPct: 10,
	})
	if err != nil {
		t.Fatalf("NewClient(live) error = %v", err)
	}
	t.Cleanup(func() { _ = client.Close() })
	return client
}

func TestClientGetSetDel_Live(t *testing.T) {
	client := liveClient(t)
	ctx := context.Background()

	if err := client.Ping(ctx); err != nil {
		t.Fatalf("Ping() error = %v", err)
	}

	got, err := client.Get(ctx, "tree:missing")
	if err != nil {
		t.Fatalf("Get(missing) error = %v", err)
	}
	if got != "" {
		t.Fatalf("Get(missing) = %q, want empty string", got)
	}

	if err := client.SetEX(ctx, "tree:key", "value", time.Minute); err != nil {
		t.Fatalf("SetEX() error = %v", err)
	}

	got, err = client.Get(ctx, "tree:key")
	if err != nil {
		t.Fatalf("Get() error = %v", err)
	}
	if got != "value" {
		t.Fatalf("Get() = %q, want value", got)
	}

	gotBytes, err := client.GetBytes(ctx, "tree:key")
	if err != nil {
		t.Fatalf("GetBytes() error = %v", err)
	}
	if string(gotBytes) != "value" {
		t.Fatalf("GetBytes() = %q, want value", string(gotBytes))
	}

	if err := client.Del(ctx, "tree:key"); err != nil {
		t.Fatalf("Del() error = %v", err)
	}
	got, err = client.Get(ctx, "tree:key")
	if err != nil {
		t.Fatalf("Get(deleted) error = %v", err)
	}
	if got != "" {
		t.Fatalf("Get(deleted) = %q, want empty string", got)
	}
}

func TestClientSets_Live(t *testing.T) {
	client := liveClient(t)
	ctx := context.Background()

	if err := client.SAdd(ctx, "presence:users", "u1", "u2"); err != nil {
		t.Fatalf("SAdd() error = %v", err)
	}

	ok, err := client.SIsMember(ctx, "presence:users", "u1")
	if err != nil {
		t.Fatalf("SIsMember(u1) error = %v", err)
	}
	if !ok {
		t.Fatal("SIsMember(u1) = false, want true")
	}

	ok, err = client.SIsMember(ctx, "presence:users", "u3")
	if err != nil {
		t.Fatalf("SIsMember(u3) error = %v", err)
	}
	if ok {
		t.Fatal("SIsMember(u3) = true, want false")
	}

	if err := client.SRem(ctx, "presence:users", "u1"); err != nil {
		t.Fatalf("SRem() error = %v", err)
	}
	ok, err = client.SIsMember(ctx, "presence:users", "u1")
	if err != nil {
		t.Fatalf("SIsMember(removed u1) error = %v", err)
	}
	if ok {
		t.Fatal("SIsMember(removed u1) = true, want false")
	}
}

func TestApplyJitterBoundaries(t *testing.T) {
	base := 100 * time.Second
	for i := 0; i < 200; i++ {
		got := applyJitter(base)
		if got < 90*time.Second || got > 110*time.Second {
			t.Fatalf("applyJitter(%s) = %s, want within [90s, 110s]", base, got)
		}
	}

	if got := applyJitter(0); got != 0 {
		t.Fatalf("applyJitter(0) = %s, want 0", got)
	}
	if got := applyJitter(-time.Second); got != -time.Second {
		t.Fatalf("applyJitter(-1s) = %s, want -1s", got)
	}
}

func TestApplyJitterPctClampedToBounds(t *testing.T) {
	// Pct > 100 is clamped to 100, so range is ±100% i.e. [0, 2x].
	base := 60 * time.Second
	for i := 0; i < 50; i++ {
		got := applyJitterPct(base, 250)
		if got < 0 || got > 2*base {
			t.Fatalf("applyJitterPct(%s, 250) = %s, want within [0, 2x]", base, got)
		}
	}
	// Pct = 0 disables jitter entirely.
	for i := 0; i < 50; i++ {
		if got := applyJitterPct(base, 0); got != base {
			t.Fatalf("applyJitterPct(%s, 0) = %s, want %s", base, got, base)
		}
	}
}

func TestNoopClient(t *testing.T) {
	ctx := context.Background()
	client, err := NewClient(config.RedisConfig{})
	if err != nil {
		t.Fatalf("NewClient(noop) error = %v", err)
	}
	defer func() { _ = client.Close() }()

	if err := client.Ping(ctx); err != nil {
		t.Fatalf("Ping(noop) error = %v", err)
	}
	if err := client.SetEX(ctx, "tree:key", "value", time.Minute); err != nil {
		t.Fatalf("SetEX(noop) error = %v", err)
	}
	got, err := client.Get(ctx, "tree:key")
	if err != nil {
		t.Fatalf("Get(noop) error = %v", err)
	}
	if got != "" {
		t.Fatalf("Get(noop) = %q, want empty string", got)
	}
	gotBytes, err := client.GetBytes(ctx, "tree:key")
	if err != nil {
		t.Fatalf("GetBytes(noop) error = %v", err)
	}
	if gotBytes != nil {
		t.Fatalf("GetBytes(noop) = %v, want nil", gotBytes)
	}
	ok, err := client.SIsMember(ctx, "presence:users", "u1")
	if err != nil {
		t.Fatalf("SIsMember(noop) error = %v", err)
	}
	if ok {
		t.Fatal("SIsMember(noop) = true, want false")
	}

	ch := client.Subscribe(ctx, "presence:events")
	if _, ok := <-ch; ok {
		t.Fatal("Subscribe(noop) channel is open, want closed")
	}

	if _, err := client.RunScript(ctx, redis.NewScript("return 1"), []string{"key"}); !errors.Is(err, ErrNoopClient) {
		t.Fatalf("RunScript(noop) error = %v, want ErrNoopClient", err)
	}
}

func TestDoOnceCoalescesConcurrentWork(t *testing.T) {
	client, err := NewClient(config.RedisConfig{})
	if err != nil {
		t.Fatalf("NewClient(noop) error = %v", err)
	}
	defer func() { _ = client.Close() }()

	var calls atomic.Int32
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-start
			got, err := client.DoOnce("tree:once", func() (any, error) {
				calls.Add(1)
				time.Sleep(10 * time.Millisecond)
				return "ok", nil
			})
			if err != nil {
				t.Errorf("DoOnce() error = %v", err)
				return
			}
			if got != "ok" {
				t.Errorf("DoOnce() = %v, want ok", got)
			}
		}()
	}

	close(start)
	wg.Wait()

	if calls.Load() != 1 {
		t.Fatalf("DoOnce calls = %d, want 1", calls.Load())
	}
}

func TestLayerFromKey(t *testing.T) {
	cases := []struct{ key, want string }{
		{"space:tree:proj-1:v5", "tree"},
		{"space:content:rev-abc", "content"},
		{"space:url:blob-1:get", "url"},
		{"space:presence:proj-1:item-2", "presence"},
		{"unknown:key", "unknown"},
		{"", "unknown"},
	}
	for _, c := range cases {
		if got := layerFromKey(c.key); got != c.want {
			t.Errorf("layerFromKey(%q) = %q, want %q", c.key, got, c.want)
		}
	}
}
