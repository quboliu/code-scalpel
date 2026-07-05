package ratelimit

import "context"

// Store 是限流判定的唯一 seam：进程内与分布式实现在此互换。
// 实现契约：
// 1. Allow 必须自愈：后端故障时 fail-open（放行）并让调用方可观测。
// 2. 语义 = 令牌桶：初始/上限 tokens=burst，按 rps 线性补充，取 1 枚放行、不足拒绝。
// 3. (scope, key) 复合命名空间，实现负责 key 编码与过期治理。
type Store interface {
	Allow(ctx context.Context, scope, key string, rps float64, burst int) Decision
}

// Decision 汇报判定结果与来源，供中间件区分「真拒绝」与「后端故障 fail-open」。
type Decision struct {
	Allowed  bool
	FailOpen bool // true = 后端故障导致的放行，非正常判定
}

// QuotaStore 是配额执行的预留 seam，本任务只立接口与 Noop，不接消费者。
type QuotaStore interface {
	Consume(ctx context.Context, subject, resource string, n int64) (allowed bool, remaining int64, err error)
}

type noopQuotaStore struct{}

// NewNoopQuotaStore 返回恒放行的配额实现。
func NewNoopQuotaStore() QuotaStore {
	return noopQuotaStore{}
}

func (noopQuotaStore) Consume(context.Context, string, string, int64) (bool, int64, error) {
	return true, 0, nil
}

func normalizeLimits(rps float64, burst int) (float64, int) {
	if rps <= 0 {
		rps = 1
	}
	if burst < 1 {
		burst = 1
	}
	return rps, burst
}
