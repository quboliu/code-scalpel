package cache

import (
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
)

// DoOnce coalesces concurrent work for the same key.
func (c *Client) DoOnce(key string, fn func() (any, error)) (any, error) {
	if c == nil {
		return fn()
	}
	val, err, shared := c.group.Do(key, fn)
	if shared {
		metrics.CacheSingleflightWait.Inc()
	}
	return val, err
}
