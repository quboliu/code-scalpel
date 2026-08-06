package middleware

import (
	"context"
	"fmt"
	"math/rand/v2"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/ratelimit"
)

// BenchmarkRateLimiter_Allow measures the hot path for rate limiting (single key).
func BenchmarkRateLimiter_Allow(b *testing.B) {
	rl := NewRateLimiter(ratelimit.NewInProcessStore(), "bench", 1000, 100, nil)
	ctx := context.Background()
	b.ReportAllocs()
	for b.Loop() {
		rl.store.Allow(ctx, rl.scope, "test-key", rl.rps, rl.burst)
	}
}

// BenchmarkRateLimiter_MultiKey measures rate limiting with many distinct keys.
func BenchmarkRateLimiter_MultiKey(b *testing.B) {
	for _, keyCount := range []int{10, 100, 1000} {
		b.Run(fmt.Sprintf("keys_%d", keyCount), func(b *testing.B) {
			rl := NewRateLimiter(ratelimit.NewInProcessStore(), "bench", 1000, 100, nil)
			ctx := context.Background()
			keys := make([]string, keyCount)
			for i := range keyCount {
				keys[i] = fmt.Sprintf("192.168.1.%d", i)
			}
			b.ResetTimer()
			b.ReportAllocs()
			for b.Loop() {
				rl.store.Allow(ctx, rl.scope, keys[rand.IntN(keyCount)], rl.rps, rl.burst)
			}
		})
	}
}

// BenchmarkRateLimiter_Parallel measures lock contention under concurrent assets.
func BenchmarkRateLimiter_Parallel(b *testing.B) {
	rl := NewRateLimiter(ratelimit.NewInProcessStore(), "bench", 10000, 1000, nil)
	ctx := context.Background()
	keys := make([]string, 100)
	for i := range 100 {
		keys[i] = fmt.Sprintf("192.168.1.%d", i)
	}
	b.ReportAllocs()
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			rl.store.Allow(ctx, rl.scope, keys[rand.IntN(100)], rl.rps, rl.burst)
		}
	})
}
