// Package cache provides Redis-backed cache primitives.
package cache

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

const defaultTTLJitterPct = 10

// Client wraps a Redis client with application cache semantics.
type Client struct {
	client       *redis.Client
	group        singleflight.Group
	noop         bool
	ttlJitterPct int
}

// NewClient creates a Redis cache client. Empty endpoint returns a noop client.
func NewClient(cfg config.RedisConfig) (*Client, error) {
	if strings.TrimSpace(cfg.Endpoint) == "" {
		return newNoopClient(cfg.TTLJitterPct), nil
	}

	poolSize := cfg.PoolSize
	if poolSize <= 0 {
		poolSize = 50
	}
	minIdleConns := cfg.MinIdleConns
	if minIdleConns < 0 {
		minIdleConns = 0
	}

	rdb := redis.NewClient(&redis.Options{
		Addr:         cfg.Endpoint,
		Password:     cfg.Password,
		DB:           cfg.DB,
		PoolSize:     poolSize,
		MinIdleConns: minIdleConns,
		DialTimeout:  cfg.DialTimeout,
		ReadTimeout:  cfg.ReadTimeout,
		WriteTimeout: cfg.WriteTimeout,
	})

	return &Client{
		client:       rdb,
		ttlJitterPct: normalizeJitterPct(cfg.TTLJitterPct),
	}, nil
}

// Close closes the underlying Redis client.
func (c *Client) Close() error {
	if c == nil || c.noop || c.client == nil {
		return nil
	}
	return c.client.Close()
}

// Ping verifies Redis connectivity.
func (c *Client) Ping(ctx context.Context) error {
	if c == nil || c.noop || c.client == nil {
		return nil
	}
	if err := c.client.Ping(ctx).Err(); err != nil {
		metrics.CacheErrors.WithLabelValues("get").Inc()
		return fmt.Errorf("redis ping: %w", err)
	}
	return nil
}

// RunScript 执行缓存过 SHA 的 Redis 脚本，只暴露限流等调用方需要的窄能力。
func (c *Client) RunScript(ctx context.Context, script *redis.Script, keys []string, args ...any) (any, error) {
	if c == nil || c.noop || c.client == nil {
		return nil, ErrNoopClient
	}
	if script == nil {
		return nil, errors.New("redis script is nil")
	}
	result, err := script.Run(ctx, c.client, keys, args...).Result()
	if err != nil {
		metrics.CacheErrors.WithLabelValues("script").Inc()
		return nil, fmt.Errorf("redis script: %w", err)
	}
	return result, nil
}

// Get returns a string value. Redis miss is normalized to "" and nil.
func (c *Client) Get(ctx context.Context, key string) (string, error) {
	if c == nil || c.noop || c.client == nil {
		metrics.CacheMisses.WithLabelValues(layerFromKey(key)).Inc()
		return "", nil
	}

	val, err := c.client.Get(ctx, key).Result()
	if errors.Is(err, redis.Nil) {
		metrics.CacheMisses.WithLabelValues(layerFromKey(key)).Inc()
		return "", nil
	}
	if err != nil {
		metrics.CacheErrors.WithLabelValues("get").Inc()
		return "", fmt.Errorf("redis get %q: %w", key, err)
	}

	metrics.CacheHits.WithLabelValues(layerFromKey(key)).Inc()
	return val, nil
}

// GetBytes returns bytes. Redis miss is normalized to nil and nil.
func (c *Client) GetBytes(ctx context.Context, key string) ([]byte, error) {
	if c == nil || c.noop || c.client == nil {
		metrics.CacheMisses.WithLabelValues(layerFromKey(key)).Inc()
		return nil, nil
	}

	val, err := c.client.Get(ctx, key).Bytes()
	if errors.Is(err, redis.Nil) {
		metrics.CacheMisses.WithLabelValues(layerFromKey(key)).Inc()
		return nil, nil
	}
	if err != nil {
		metrics.CacheErrors.WithLabelValues("get").Inc()
		return nil, fmt.Errorf("redis get bytes %q: %w", key, err)
	}

	metrics.CacheHits.WithLabelValues(layerFromKey(key)).Inc()
	return val, nil
}

// SetEX stores a value with TTL after applying jitter.
func (c *Client) SetEX(ctx context.Context, key string, val any, ttl time.Duration) error {
	if c == nil || c.noop || c.client == nil {
		return nil
	}
	if err := c.client.Set(ctx, key, val, c.applyJitter(ttl)).Err(); err != nil {
		metrics.CacheErrors.WithLabelValues("set").Inc()
		return fmt.Errorf("redis set %q: %w", key, err)
	}
	return nil
}

// Del deletes one or more keys.
func (c *Client) Del(ctx context.Context, keys ...string) error {
	if c == nil || c.noop || c.client == nil || len(keys) == 0 {
		return nil
	}
	if err := c.client.Del(ctx, keys...).Err(); err != nil {
		metrics.CacheErrors.WithLabelValues("del").Inc()
		return fmt.Errorf("redis del: %w", err)
	}
	return nil
}

// SAdd adds members to a Redis set.
func (c *Client) SAdd(ctx context.Context, key string, members ...string) error {
	if c == nil || c.noop || c.client == nil || len(members) == 0 {
		return nil
	}
	if err := c.client.SAdd(ctx, key, stringMembers(members)...).Err(); err != nil {
		metrics.CacheErrors.WithLabelValues("set").Inc()
		return fmt.Errorf("redis sadd %q: %w", key, err)
	}
	return nil
}

// SRem removes members from a Redis set.
func (c *Client) SRem(ctx context.Context, key string, members ...string) error {
	if c == nil || c.noop || c.client == nil || len(members) == 0 {
		return nil
	}
	if err := c.client.SRem(ctx, key, stringMembers(members)...).Err(); err != nil {
		metrics.CacheErrors.WithLabelValues("del").Inc()
		return fmt.Errorf("redis srem %q: %w", key, err)
	}
	return nil
}

// SIsMember reports whether member belongs to the set key.
func (c *Client) SIsMember(ctx context.Context, key, member string) (bool, error) {
	if c == nil || c.noop || c.client == nil {
		return false, nil
	}
	ok, err := c.client.SIsMember(ctx, key, member).Result()
	if err != nil {
		metrics.CacheErrors.WithLabelValues("get").Inc()
		return false, fmt.Errorf("redis sismember %q: %w", key, err)
	}
	return ok, nil
}

// Subscribe subscribes to a channel and emits message payloads until ctx is done.
func (c *Client) Subscribe(ctx context.Context, channel string) <-chan string {
	out := make(chan string)
	if c == nil || c.noop || c.client == nil {
		close(out)
		return out
	}

	pubsub := c.client.Subscribe(ctx, channel)
	go func() {
		defer close(out)
		defer pubsub.Close()

		if _, err := pubsub.Receive(ctx); err != nil {
			metrics.CacheErrors.WithLabelValues("sub").Inc()
			return
		}

		msgs := pubsub.Channel()
		for {
			select {
			case <-ctx.Done():
				return
			case msg, ok := <-msgs:
				if !ok {
					return
				}
				select {
				case out <- msg.Payload:
				case <-ctx.Done():
					return
				}
			}
		}
	}()

	return out
}

// Publish publishes a message to a channel.
func (c *Client) Publish(ctx context.Context, channel, msg string) error {
	if c == nil || c.noop || c.client == nil {
		return nil
	}
	if err := c.client.Publish(ctx, channel, msg).Err(); err != nil {
		metrics.CacheErrors.WithLabelValues("pub").Inc()
		return fmt.Errorf("redis publish %q: %w", channel, err)
	}
	return nil
}

func (c *Client) applyJitter(ttl time.Duration) time.Duration {
	if c == nil {
		return applyJitter(ttl)
	}
	return applyJitterPct(ttl, c.ttlJitterPct)
}

func applyJitter(ttl time.Duration) time.Duration {
	return applyJitterPct(ttl, defaultTTLJitterPct)
}

func applyJitterPct(ttl time.Duration, pct int) time.Duration {
	if ttl <= 0 {
		return ttl
	}
	pct = normalizeJitterPct(pct)
	if pct == 0 {
		return ttl
	}

	max := int64(pct*2 + 1)
	n, err := rand.Int(rand.Reader, big.NewInt(max))
	if err != nil {
		return ttl
	}

	offsetPct := int64(pct) - n.Int64()
	return ttl + time.Duration(ttl.Nanoseconds()*offsetPct/100)
}

func normalizeJitterPct(pct int) int {
	if pct < 0 {
		return 0
	}
	if pct > 100 {
		return 100
	}
	return pct
}

func stringMembers(members []string) []any {
	values := make([]any, 0, len(members))
	for _, member := range members {
		values = append(values, member)
	}
	return values
}

func layerFromKey(key string) string {
	for _, part := range strings.Split(strings.TrimSpace(key), ":") {
		switch part {
		case "tree", "content", "url", "presence":
			return part
		}
	}
	return "unknown"
}
