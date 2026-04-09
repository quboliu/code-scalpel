package middleware

import (
	"fmt"
	"math/rand/v2"
	"testing"
)

// BenchmarkRateLimiter_Allow measures the hot path for rate limiting (single key).
func BenchmarkRateLimiter_Allow(b *testing.B) {
	rl := NewRateLimiter("bench", 1000, 100, nil)
	b.ReportAllocs()
	for b.Loop() {
		rl.allow("test-key")
	}
}

// BenchmarkRateLimiter_MultiKey measures rate limiting with many distinct keys.
func BenchmarkRateLimiter_MultiKey(b *testing.B) {
	for _, keyCount := range []int{10, 100, 1000} {
		b.Run(fmt.Sprintf("keys_%d", keyCount), func(b *testing.B) {
			rl := NewRateLimiter("bench", 1000, 100, nil)
			keys := make([]string, keyCount)
			for i := range keyCount {
				keys[i] = fmt.Sprintf("192.168.1.%d", i)
			}
			b.ResetTimer()
			b.ReportAllocs()
			for b.Loop() {
				rl.allow(keys[rand.IntN(keyCount)])
			}
		})
	}
}

// BenchmarkRateLimiter_Parallel measures lock contention under concurrent access.
func BenchmarkRateLimiter_Parallel(b *testing.B) {
	rl := NewRateLimiter("bench", 10000, 1000, nil)
	keys := make([]string, 100)
	for i := range 100 {
		keys[i] = fmt.Sprintf("192.168.1.%d", i)
	}
	b.ReportAllocs()
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			rl.allow(keys[rand.IntN(100)])
		}
	})
}
