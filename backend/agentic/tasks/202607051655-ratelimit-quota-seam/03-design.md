# 03 方案设计

- **task-id**：202607051655-ratelimit-quota-seam
- **分工**：接口由 Claude 定稿（本文档，热路径红线），实施派 codex，Claude 逐行 review，haiku subagent 做行为对账二审（两实现判定一致性核对属机械审查）。

## 接口定稿（Claude，不许实施时变形）

新包 `pkg/ratelimit`：

```go
// Store 是限流判定的唯一 seam：进程内与分布式实现在此互换。
// 实现契约：
// 1. Allow 必须自愈——后端故障时 fail-open（放行）并让调用方可观测（metric 由中间件层记）；
//    限流是防滥用手段，绝不允许成为可用性故障点。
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

// QuotaStore 是配额执行的预留 seam（A3 授权层 / Phase 2 计费的既定路线，
// 本任务只立接口与 Noop，不接消费者——subject/resource 维度按统一资产模型预留）。
type QuotaStore interface {
    Consume(ctx context.Context, subject, resource string, n int64) (allowed bool, remaining int64, err error)
}
```

实现：
1. `NewInProcessStore()`——现 `rate_limit.go` 令牌桶逻辑**原样平移**（含清扫策略），行为零差异；
2. `NewRedisStore(scripter Scripter, fallback Store)`——Lua 原子令牌桶（`rl:{scope}:{key}` 存 tokens+lastRefill 两字段 hash，PEXPIRE = 桶满时间×2）；任何 Redis 错误 → `fallback.Allow(...)` 且 `Decision.FailOpen=true`；`Scripter` 是窄接口 `RunScript(ctx, script, keys []string, args ...any) (any, error)`，由 `pkg/cache.Client` 新增同名方法满足（noop 客户端返回 ErrNoop → 恒走 fallback）；
3. `NewNoopQuotaStore()`——恒 allowed。

## 变更点

- `pkg/api/middleware/rate_limit.go`：删本地桶实现，`NewRateLimiter(store ratelimit.Store, scope string, rps float64, burst int, keyFunc RateLimitKeyFunc)`；`Middleware()` 保形（429 JSON 与 metric 不变），FailOpen 时新增 `metrics.HTTPRateLimitFailOpenTotal`（新 counter，pkg/metrics 注册）计数；
- `pkg/api/router.go:126-132`：按 `cfg.Server.RateLimitBackend`（新 env `RATE_LIMIT_BACKEND` auto|memory|redis，默认 auto）构造一次 store，四调用点传入；auto = cacheClient 可用（非 noop）即 Redis 否则 memory；
- `pkg/cache`：`Client.RunScript` 窄方法（redis.Script 缓存 EVALSHA），noop 对应实现返回哨兵错误；
- compose：无需变更（Redis 已在栈内，auto 生效）；
- 测试：① in-process 语义表（burst 耗尽/补充/上限封顶/多 key 隔离）；② Redis 店同表跑 miniredis；③ **跨实现对账**——同一时序参数序列两实现判定一致（容忍浮点毫厘差异用宽松步长）；④ Redis 故障注入（关闭 miniredis）→ FailOpen=true 且放行；⑤ middleware 429 与 metric 保形测试。

## 候选对比（关键决策）

| 决策 | 选定 | 弃选理由 |
| --- | --- | --- |
| Redis 数据结构 | hash{tokens,ts} + Lua 原子读改写 | INCR+EXPIRE 固定窗口——突刺语义与现状令牌桶不一致，违背行为保持 |
| 故障策略 | fail-open + fallback 进程内 + metric | fail-closed 会让 Redis 抖动放大成全站 429，限流不值得这个代价 |
| QuotaStore 位置 | 同包立接口 + Noop，不接线 | 单独任务再立会丢失「同一 seam 家族」的设计一致性；接消费者则超范围 |
| Scripter 窄接口 | cache.Client 加方法 | 暴露 `*redis.Client` 会把整个 redis API 变成隐式契约 |

## 兼容性与回滚

- 四调用点行为保持（memory 路径逐字平移）；`RATE_LIMIT_BACKEND=memory` 即回滚到现状语义；代码回滚 = revert 单 commit。

## 验证方案

1. `go build ./...` + `go vet` + 新测试全绿；
2. 部署主栈后 auto 模式实测：对 `/api/v1/auth/login` 连发 >burst 次 curl，观测 429 出现；`redis-cli keys 'rl:*'` 确认判定落 Redis；
3. 停 Redis 容器 10 秒内连发（fail-open 应放行）→ 恢复（**测完立即恢复 Redis，避免影响主栈缓存**）。
