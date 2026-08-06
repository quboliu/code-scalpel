# 01 需求分析

- **task-id**：202607051655-ratelimit-quota-seam
- **级别**：A（多文件重构 + 新包；行为保持，无 schema/公共接口变更）
- **来源**：架构评审债务 **D11**（进程内状态阻断多副本）、一步到位项 **A8**。

## 背景

限流判定状态存进程内 map（`pkg/api/middleware/rate_limit.go:22-32`，手写令牌桶 + Mutex）：多副本部署下实际速率 = 配置 × 副本数，无法作为真实闸门；且判定逻辑与 gin 中间件耦合，无法被非 HTTP 面（未来 MCP/Agent 配额）复用。配额（quota）目前完全不存在，而 Phase 2 计费/org 配额已是既定路线。

## 目标

1. 抽出 `ratelimit.Store` 判定接口（唯一 seam）：进程内实现（现逻辑平移）+ Redis 实现（Lua 原子令牌桶，故障 fail-open 回退进程内 + metric）；
2. 中间件保形：`Middleware()`、429 JSON、`codescalpel_http_rate_limited_total` metric、四个调用点语义完全不变；
3. 后端可配：`RATE_LIMIT_BACKEND=auto|memory|redis`（默认 auto：Redis 可用即用，否则进程内）；
4. 预留 `QuotaStore` 接口 + Noop 实现（A3/计费时代的既定 seam，本任务不接消费者）。

## 非目标

- 扩大限流覆盖面（仍只挂现有 4 端点，扩面是策略决策非本任务）；
- 真实配额执行/计费；
- files 进程 cache 等其它进程内状态（Phase 1 P1-2）。

## 验收标准

1. 单机（memory 后端）行为与现状完全一致：既有语义单测平移全绿；
2. Redis 后端：Lua 桶在 miniredis 上通过速率/burst/补充语义测试；**Redis 故障注入时 fail-open 放行 + fallback metric 计数**（限流绝不成为可用性故障点）；
3. 两实现对同一速率参数序列给出一致判定（跨实现对账测试）；
4. `go build ./...` + 相关包测试全绿；部署后 4 个限流端点 curl 超速实测 429（auto 模式走 Redis——主栈有 Redis）。

## 约束与风险

- 接口是每请求热路径：设计 Claude 亲自定稿，codex 实施，Claude 逐行 review；
- Redis 单次判定引入 ~0.2-1ms 时延：仅 4 个低频端点（auth/observability/cody/graph-query），可接受；
- miniredis 为 test-only 新依赖。
