# 现状分析

## 文档信息

- Task ID: 202605240925-redis-cache-layer
- 日期: 2026-05-24

## 当前功能实现位置

- 当前仓库没有 `pkg/cache/` 目录，也没有通用 Redis client。
- `pkg/metrics/metrics.go` 已使用 `promauto` 注册 Prometheus 指标，包内有未导出的 `namespace = "codescalpel"`。
- `internal/config/config.go` 使用 `github.com/caarlos0/env/v10` 加载配置，`Config` 目前包含 Server、Database、Neo4j、MinIO、S3、JWT、Sandbox、Worker、Graph、Generation、Embedding、Observability、Agent 等配置。
- `deployments/docker-compose.yml` 已定义 postgres、neo4j、minio、server、worker、generation-worker、frontend、observability 与 renderer 服务，没有 Redis。
- `pkg/storage/s3/client.go` 是现有基础设施 client wrapper 参考，采用 `NewClient`、`Close` 或资源方法、metrics hook 的风格。

## 关键代码路径

- 配置加载: `internal/config.Load()` -> `env.Parse(cfg)` -> 默认值和环境变量填充。
- metrics 注册: `pkg/metrics` 包初始化时通过 `promauto.NewCounterVec` 等注册。
- compose 后端启动: `server` 服务从 environment 注入依赖配置，并通过 `depends_on` 等待基础设施健康。

## 数据流/调用链

- 后续调用方会通过 `config.RedisConfig` 调用 `cache.NewClient(cfg)`。
- `Client.Get/GetBytes` 会读取 Redis；miss 被归一为空值和 nil error。
- `Client.SetEX` 会先计算 jitter 后写入 Redis。
- `Client.DoOnce` 会用 singleflight 合并同 key 并发回源。
- `Client.Subscribe/Publish` 使用 Redis pub/sub 传递字符串消息。

## 已知问题

- 没有 Redis client 时，后续 Space 缓存接入缺少统一错误、miss 和指标语义。
- 没有 TTL jitter 与 singleflight 时，热点 key 过期可能造成雪崩或击穿。
- 没有 noop client 时，未配置 Redis 的环境可能需要调用方做额外 nil 判断。

## 相关模块、接口、配置、表结构

- 相关模块: `pkg/cache`、`pkg/metrics`、`internal/config`、`deployments/docker-compose.yml`。
- 相关接口: 新增 Redis cache client 对外方法。
- 相关配置: 新增 `REDIS_ENDPOINT`、`REDIS_PASSWORD`、`REDIS_DB`、`REDIS_POOL_SIZE`、`REDIS_MIN_IDLE_CONNS`、`REDIS_DIAL_TIMEOUT`、`REDIS_READ_TIMEOUT`、`REDIS_WRITE_TIMEOUT`、`REDIS_TTL_JITTER_PCT`。
- 表结构: 不涉及数据库结构变更。

## 可能受影响的上下游

- 上游: 环境变量、docker-compose Redis 服务健康状态。
- 下游: 后续 Space 业务缓存接入、监控面板、服务启动流程。
- 不影响: `pkg/api/space/`、`internal/models/`、`cmd/server/main.go`。
