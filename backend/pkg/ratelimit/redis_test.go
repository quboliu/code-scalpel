package ratelimit

import (
	"context"
	"errors"
	"math"
	"testing"
	"time"

	"github.com/redis/go-redis/v9"
)

func TestRedisStoreFailOpenOnScriptError(t *testing.T) {
	ctx := context.Background()
	now := time.Unix(400, 0)
	fallback := NewInProcessStore()
	fallback.now = func() time.Time { return now }
	assertDecision(t, fallback.Allow(ctx, "scope", "key", 1, 1), true, false)
	assertDecision(t, fallback.Allow(ctx, "scope", "key", 1, 1), false, false)

	store := NewRedisStore(errorScripter{err: errors.New("redis down")}, fallback)
	store.now = func() time.Time { return now }

	// 组长语义修正后的契约：Redis 故障 = 降级为进程内判定（保留爆破防护），
	// 而非无条件放行。已耗尽的桶 → 拒绝 + FailOpen；新 key → 放行 + FailOpen。
	got := store.Allow(ctx, "scope", "key", 1, 1)
	assertDecision(t, got, false, true)
	fresh := store.Allow(ctx, "scope", "fresh-key", 1, 1)
	assertDecision(t, fresh, true, true)
}

func TestRedisStoreMatchesInProcessWithScriptSimulator(t *testing.T) {
	ctx := context.Background()
	base := time.Unix(500, 0)
	now := base
	inProcess := NewInProcessStore()
	inProcess.now = func() time.Time { return now }
	scripter := newScriptSimulator()
	redisStore := NewRedisStore(scripter, NewInProcessStore())
	redisStore.now = func() time.Time { return now }

	steps := []time.Duration{
		0,
		0,
		0,
		500 * time.Millisecond,
		500 * time.Millisecond,
		3 * time.Second,
		0,
		0,
	}
	for i, step := range steps {
		now = now.Add(step)
		gotMemory := inProcess.Allow(ctx, "scope", "user", 1, 2)
		gotRedis := redisStore.Allow(ctx, "scope", "user", 1, 2)
		if gotMemory != gotRedis {
			t.Fatalf("step %d decision mismatch: memory=%+v redis=%+v", i, gotMemory, gotRedis)
		}
	}

	if scripter.lastKey != "rl:scope:user" {
		t.Fatalf("redis key = %q, want rl:scope:user", scripter.lastKey)
	}
	if scripter.lastTTLMS != int64(time.Minute/time.Millisecond) {
		t.Fatalf("ttl ms = %d, want %d", scripter.lastTTLMS, int64(time.Minute/time.Millisecond))
	}
}

func TestRedisBucketTTLMS(t *testing.T) {
	tests := []struct {
		name  string
		rps   float64
		burst int
		want  int64
	}{
		{name: "minimum", rps: 0.5, burst: 5, want: int64(time.Minute / time.Millisecond)},
		{name: "ceil above minimum", rps: 0.0003, burst: 1, want: int64(math.Ceil((1 / 0.0003) * 2 * 1000))},
		{name: "slow bucket above minimum", rps: 0.01, burst: 1, want: 200000},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := redisBucketTTLMS(tt.rps, tt.burst); got != tt.want {
				t.Fatalf("redisBucketTTLMS(%v, %d) = %d, want %d", tt.rps, tt.burst, got, tt.want)
			}
		})
	}
}

type errorScripter struct {
	err error
}

func (s errorScripter) RunScript(context.Context, *redis.Script, []string, ...any) (any, error) {
	return nil, s.err
}

type scriptSimulator struct {
	buckets   map[string]scriptBucket
	lastKey   string
	lastTTLMS int64
}

type scriptBucket struct {
	tokens       float64
	lastRefillMS int64
}

func newScriptSimulator() *scriptSimulator {
	return &scriptSimulator{buckets: make(map[string]scriptBucket)}
}

func (s *scriptSimulator) RunScript(_ context.Context, _ *redis.Script, keys []string, args ...any) (any, error) {
	key := keys[0]
	nowMS := args[0].(int64)
	rps := args[1].(float64)
	burst := args[2].(int)
	ttlMS := args[3].(int64)
	s.lastKey = key
	s.lastTTLMS = ttlMS

	bucket, ok := s.buckets[key]
	if !ok {
		bucket = scriptBucket{
			tokens:       float64(burst),
			lastRefillMS: nowMS,
		}
	}

	elapsedMS := nowMS - bucket.lastRefillMS
	if elapsedMS > 0 {
		bucket.tokens = math.Min(float64(burst), bucket.tokens+(float64(elapsedMS)/1000)*rps)
		bucket.lastRefillMS = nowMS
	}

	allowed := int64(0)
	if bucket.tokens >= 1 {
		bucket.tokens -= 1
		allowed = 1
	}
	s.buckets[key] = bucket
	return allowed, nil
}
