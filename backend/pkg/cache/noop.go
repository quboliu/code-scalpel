package cache

import "errors"

// ErrNoopClient 表示当前 cache client 是 noop 模式，调用方可按降级路径处理。
var ErrNoopClient = errors.New("cache noop client")

// newNoopClient returns a Client in noop mode: every operation is a silent
// no-op so callers (and the rest of the application) can wire cache without
// crashing when REDIS_ENDPOINT is unset (dev box / unit test / degraded mode).
//
// task 202605240923-m1-T4: codex authored a NoopClient wrapper that hit a
// receiver-mismatch (value vs pointer); simplified here — a Client with the
// noop flag set is enough, no embedding tricks needed.
func newNoopClient(ttlJitterPct int) *Client {
	return &Client{
		noop:         true,
		ttlJitterPct: normalizeJitterPct(ttlJitterPct),
	}
}

// IsNoop 汇报当前 client 是否没有真实 Redis 后端。
func (c *Client) IsNoop() bool {
	return c == nil || c.noop || c.client == nil
}
