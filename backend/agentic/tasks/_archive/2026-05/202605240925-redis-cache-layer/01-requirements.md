# 需求分析

## 文档信息

- Task ID: 202605240925-redis-cache-layer
- 日期: 2026-05-24
- 任务级别: P 级

## 需求背景

T4 需要为后端从零接入 Redis 缓存基础层，供后续 Claude 主导的 Space 业务缓存接入使用。本任务只提供通用缓存 client、singleflight 防击穿封装、Noop 降级、缓存指标与本地 compose Redis 单实例，不接入 Space 业务代码。

## 目标

- 新增 `pkg/cache` 包，基于 `github.com/redis/go-redis/v9` 封装 Redis client。
- 提供空 Redis endpoint 时的 noop 行为，避免调用方空指针。
- 提供 TTL jitter 与 singleflight，降低缓存雪崩和击穿风险。
- 新增缓存 Prometheus 指标，覆盖 hit、miss、error、singleflight wait。
- 在配置中加入 `RedisConfig`，并挂载到全局 `Config`。
- 在 `deployments/docker-compose.yml` 中加入 Redis 单实例，并让后端服务依赖 Redis。
- 增加 miniredis 单元测试，覆盖基础命令与 jitter 边界。

## 非目标

- 不修改 `pkg/api/space/`、`internal/models/`、`cmd/server/main.go`。
- 不实现 Space 业务 cache key、cache-aside、AfterCommit 失效逻辑。
- 不实现 Redis Sentinel、Cluster 或高可用拓扑。
- 不做单元测试以外的功能测试。

## 输入输出

- 输入: `config.RedisConfig`、Redis key/value、集合 member、pub/sub channel 与消息。
- 输出: 通用缓存读写结果、miss 统一返回空值、错误指标、Redis compose 服务。

## 影响范围

- 新增 `pkg/cache/`。
- 新增 `pkg/metrics/cache.go`。
- 修改 `internal/config/config.go`，增加 Redis 配置结构和 `Config.Redis` 字段。
- 修改 `deployments/docker-compose.yml`，新增 Redis 服务并调整 server 环境变量与依赖。
- 更新 Go module 依赖。

## 约束条件

- `Get` miss 必须返回 `""` 和 `nil`。
- `GetBytes` miss 必须返回 `nil` 和 `nil`。
- `SetEX` 必须应用 TTL jitter，默认按配置 ±10%。
- `Subscribe` 只返回只读字符串 channel，内部包装 go-redis pubsub。
- Redis endpoint 为空时必须可用 noop 行为。
- 文件路径必须使用任务指定路径，方便后续 Claude import。

## 风险点

- 配置新增字段可能影响 env parse，需要保持默认值完整。
- docker-compose 增加 Redis 依赖后，server 本地启动会等待 Redis healthcheck。
- 指标使用 `promauto` 注册，命名需避免与已有指标冲突。
- pub/sub goroutine 需要随 context 退出，避免泄漏。

## 高风险改动附加要求

- 风险评估: 本任务修改 compose 部署编排，属于部署配置变更；影响本地 compose 启动路径，不改生产代码启动入口。
- 回滚方案: 回退 `deployments/docker-compose.yml` 中 Redis 服务、server Redis env 与 depends_on；回退 `internal/config` Redis 字段；移除新增 cache/metrics 文件与依赖。
- 灰度/分批发布建议: 先以 `REDIS_ENDPOINT=""` noop 模式发布代码，再在 compose 或环境中启用 Redis endpoint。
- 监控观察点: `codescalpel_cache_hits_total`、`codescalpel_cache_misses_total`、`codescalpel_cache_errors_total`、`codescalpel_cache_singleflight_wait_total`。

## 验收标准

- `pkg/cache` 对外方法签名满足任务要求。
- Redis miss 行为、集合操作、删除、TTL jitter 有单元测试覆盖。
- `go build ./...` 通过。
- `go test ./pkg/cache/... ./pkg/metrics/...` 通过。
- 未修改 `pkg/api/space/`、`internal/models/`、`cmd/server/main.go`。
