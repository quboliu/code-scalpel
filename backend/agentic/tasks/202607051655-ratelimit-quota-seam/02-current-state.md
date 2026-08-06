# 02 现状分析

- **task-id**：202607051655-ratelimit-quota-seam

## 限流现状

- `pkg/api/middleware/rate_limit.go`（120 行）：`RateLimiter` struct = 进程内 `map[string]*rateLimiterEntry` + Mutex；令牌桶语义——初始 tokens=burst、按 elapsed×rps 补充至 burst 上限、<1 拒绝；内联清扫（5min 间隔、15min TTL）；`Middleware()` 429 JSON + `metrics.HTTPRateLimitedTotal.WithLabelValues(scope)`；
- 调用点仅 `pkg/api/router.go:128-132` 四处，全部 `middleware.NewRateLimiter(scope, rps, burst, keyFunc).Middleware()` 构造式：auth_public(0.5/5, IP)、observability_overview(0.2/6, UserOrIP)、cody_public(0.2/3, IP)、graph_query(1/3, UserOrIP)；
- keyFunc：`RateLimitByIP` / `RateLimitByUserOrIP`（middleware 包内，依赖 gin.Context 与 GetUserID）。

## Redis 基础设施

- `pkg/cache`：`Client` 包装私有 `*redis.Client`（redis.go:23-24），nil 容忍 + `noop.go` 空实现；已有 singleflight/pub-sub 能力；**无脚本执行暴露**——需加窄方法（如 `RunScript`）而非暴露底层客户端；
- 主栈 Redis 常驻（compose redis:7-alpine，allkeys-lru 512mb）——**注意**：allkeys-lru 会在内存满时逐出限流 key，语义 = 偶发放宽（fail-open 同向，可接受，需在实现注释声明）；
- router 侧已有 `r.cacheClient` 可用（Router struct 持有）。

## 无配额系统

- 全库无 quota/entitlement 概念；Phase 2 计费与 A3 授权层需要 subject×resource 维度的消费接口。

## 测试现状

- middleware 包无 rate_limit 测试（仅 bench_test.go 与 A5 新增的 cors_test.go）；
- go.mod 无 miniredis；`pkg/cache/redis_test.go` 存在（实施时参考其测试模式）。
