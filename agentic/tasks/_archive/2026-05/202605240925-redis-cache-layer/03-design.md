# 方案设计

## 文档信息

- Task ID: 202605240925-redis-cache-layer
- 日期: 2026-05-24

## 候选方案对比

| 方案 | 做法 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 业务层直接使用 go-redis | 接入快 | miss、metrics、jitter、noop 语义分散 | 不采用 |
| B | 新增通用 `pkg/cache.Client` wrapper | 统一基础设施语义，后续业务接入简单 | 需要新增封装与测试 | 采用 |
| C | 在本任务直接接入 Space cache-aside | 业务效果完整 | 会修改 T3/T4 协作边界内的 Space 代码 | 不采用 |

## 最终方案与选择理由

采用方案 B：新增 `pkg/cache` 通用 Redis wrapper。该方案满足任务边界，只提供可复用基础设施，不修改 Space 业务目录。`Client` 内部封装 `*redis.Client`、singleflight group、TTL jitter 百分比和 noop 标记；`NewClient` 在 `cfg.Endpoint` 为空时返回可用 noop client。

## 变更点清单

- 新增 `pkg/cache/redis.go`：Redis client、基础命令、TTL jitter、pub/sub 和指标记录。
- 新增 `pkg/cache/singleflight.go`：`DoOnce` 封装。
- 新增 `pkg/cache/noop.go`：noop client 构造与说明。
- 新增 `pkg/cache/redis_test.go`：miniredis 单元测试。
- 新增 `pkg/metrics/cache.go`：缓存指标。
- 修改 `internal/config/config.go`：增加 `RedisConfig` 与 `Config.Redis`。
- 修改 `deployments/docker-compose.yml`：增加 Redis 服务，server 注入 `REDIS_ENDPOINT=redis:6379` 并依赖 Redis healthcheck。
- 更新 `go.mod`/`go.sum`。

## 接口/数据结构/配置变更

- 新增 `config.RedisConfig`，字段与默认值按需求定义。
- 新增 `cache.Client` 对外方法：
  - `NewClient`
  - `Close`
  - `Ping`
  - `Get`
  - `GetBytes`
  - `SetEX`
  - `Del`
  - `SAdd`
  - `SRem`
  - `SIsMember`
  - `Subscribe`
  - `Publish`
  - `DoOnce`
- 新增 Prometheus 指标：
  - `CacheHits`，label: `layer`
  - `CacheMisses`，label: `layer`
  - `CacheErrors`，label: `op`
  - `CacheSingleflightWait`

## 兼容性影响

- 默认 `REDIS_ENDPOINT=""` 时 `NewClient` 返回 noop client，不要求所有环境立即启动 Redis。
- compose 环境显式配置 `REDIS_ENDPOINT=redis:6379`，server 会等待 Redis 健康。
- 不改现有 API、模型、服务入口，业务行为不应改变。

## 回滚方案

- 回退新增 `pkg/cache` 与 `pkg/metrics/cache.go`。
- 回退 `internal/config/config.go` 的 Redis 配置字段。
- 回退 `deployments/docker-compose.yml` 的 Redis 服务、server env 与 depends_on。
- 运行 `go mod tidy` 清理 Redis/miniredis 依赖。

## 验证方案

- 运行 `go test ./pkg/cache/... ./pkg/metrics/...`，覆盖基础 Redis wrapper 行为与 metrics 包编译。
- 运行 `go build ./...`，确认全仓可编译。
- 检查 git diff，确认未修改 `pkg/api/space/`、`internal/models/`、`cmd/server/main.go`。

## 高风险改动附加内容

- 风险评估: compose Redis 依赖可能导致 Redis 镜像不可拉取或 Redis healthcheck 失败时 server 无法启动。
- 灰度建议: 代码先以 noop endpoint 发布；需要启用缓存的环境再设置 endpoint。
- 监控观察点: Redis 错误计数、命中率、singleflight wait 次数。
- 回滚优先级: 若启动阻塞，先移除 compose `server.depends_on.redis` 或将 `REDIS_ENDPOINT` 清空回到 noop。
