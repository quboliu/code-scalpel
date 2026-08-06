package ratelimit

import (
	"context"
	"math"
	"strconv"
	"time"

	"github.com/redis/go-redis/v9"
)

// Scripter 是 Redis 脚本执行的窄接口，避免把完整 redis client 泄漏成契约。
type Scripter interface {
	RunScript(ctx context.Context, script *redis.Script, keys []string, args ...any) (any, error)
}

type RedisStore struct {
	scripter Scripter
	fallback Store
	now      func() time.Time
}

var redisTokenBucketScript = redis.NewScript(`
local key = KEYS[1]
local now_ms = tonumber(ARGV[1])
local rps = tonumber(ARGV[2])
local burst = tonumber(ARGV[3])
local ttl_ms = tonumber(ARGV[4])

local values = redis.call("HMGET", key, "tokens", "last_refill_ms")
local tokens = tonumber(values[1])
local last_refill_ms = tonumber(values[2])
if tokens == nil or last_refill_ms == nil then
	tokens = burst
	last_refill_ms = now_ms
end

local elapsed_ms = now_ms - last_refill_ms
if elapsed_ms > 0 then
	local elapsed_s = elapsed_ms / 1000
	tokens = math.min(burst, tokens + elapsed_s * rps)
	last_refill_ms = now_ms
end

local allowed = 0
if tokens >= 1 then
	tokens = tokens - 1
	allowed = 1
end

redis.call("HSET", key, "tokens", tokens, "last_refill_ms", last_refill_ms)
redis.call("PEXPIRE", key, ttl_ms)
return allowed
`)

// NewRedisStore 创建 Redis Lua 原子令牌桶实现。
// Redis 若配置 allkeys-lru，限流 key 被逐出会按新桶处理；语义是短暂放宽，与 fail-open 策略同向。
func NewRedisStore(scripter Scripter, fallback Store) *RedisStore {
	if fallback == nil {
		fallback = NewInProcessStore()
	}
	return &RedisStore{
		scripter: scripter,
		fallback: fallback,
		now:      time.Now,
	}
}

// redisDecisionTimeout 限定单次分布式判定耗时：Redis 故障时 go-redis 拨号
// 重试可拖 1-2s，会把这段延迟叠加到被限流端点的每个请求上（登录 +1.7s 实测）。
// 超时即快速降级进程内判定，故障期时延上界 = 本值。
const redisDecisionTimeout = 150 * time.Millisecond

func (s *RedisStore) Allow(ctx context.Context, scope, key string, rps float64, burst int) Decision {
	if s == nil || s.scripter == nil {
		return s.failOpen(ctx, scope, key, rps, burst)
	}
	rps, burst = normalizeLimits(rps, burst)
	nowMS := s.now().UnixNano() / int64(time.Millisecond)
	ttlMS := redisBucketTTLMS(rps, burst)

	scriptCtx, cancel := context.WithTimeout(ctx, redisDecisionTimeout)
	defer cancel()
	result, err := s.scripter.RunScript(scriptCtx, redisTokenBucketScript, []string{redisKey(scope, key)}, nowMS, rps, burst, ttlMS)
	if err != nil {
		return s.failOpen(ctx, scope, key, rps, burst)
	}
	allowed, ok := scriptAllowed(result)
	if !ok {
		return s.failOpen(ctx, scope, key, rps, burst)
	}
	return Decision{Allowed: allowed}
}

// failOpen 语义修正（组长 review）：Redis 故障时必须降级为进程内判定，
// 而不是无条件放行——否则 Redis 抖动/被打挂期间 auth 爆破防护归零。
// FailOpen=true 表示「判定来自降级路径」，供 metric 区分观测。
func (s *RedisStore) failOpen(ctx context.Context, scope, key string, rps float64, burst int) Decision {
	if s != nil && s.fallback != nil {
		d := s.fallback.Allow(ctx, scope, key, rps, burst)
		return Decision{Allowed: d.Allowed, FailOpen: true}
	}
	return Decision{Allowed: true, FailOpen: true}
}

func redisKey(scope, key string) string {
	return "rl:" + scope + ":" + key
}

func redisBucketTTLMS(rps float64, burst int) int64 {
	rps, burst = normalizeLimits(rps, burst)
	ttl := int64(math.Ceil((float64(burst) / rps) * 2 * float64(time.Second/time.Millisecond)))
	minTTL := int64(time.Minute / time.Millisecond)
	if ttl < minTTL {
		return minTTL
	}
	return ttl
}

func scriptAllowed(result any) (bool, bool) {
	switch v := result.(type) {
	case int64:
		return v == 1, v == 0 || v == 1
	case int:
		return v == 1, v == 0 || v == 1
	case uint64:
		return v == 1, v == 0 || v == 1
	case string:
		n, err := strconv.ParseInt(v, 10, 64)
		return n == 1, err == nil && (n == 0 || n == 1)
	case []byte:
		n, err := strconv.ParseInt(string(v), 10, 64)
		return n == 1, err == nil && (n == 0 || n == 1)
	default:
		return false, false
	}
}
