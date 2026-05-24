package cache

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
