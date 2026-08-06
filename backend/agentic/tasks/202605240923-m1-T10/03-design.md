# 03 方案设计

## 文档信息

- Task ID: 202605240923-m1-T10
- 需求标题: HA 升级 docker-compose overlay
- 日期: 2026-05-24
- 负责人: Codex

## 1. 设计目标

- 新增 HA overlay，保留 base compose 的单机开发模式。
- MinIO 使用 4 节点、每节点 2 个数据挂载点，通过 `minio-lb` 聚合对外 S3 API。
- Redis 使用 1 主 2 从 3 Sentinel，应用本期仍指向 master。
- PgBouncer 作为服务占位启动，应用本期仍直连 Postgres。
- overlay 必须可被 Docker Compose 解析。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接修改 `deployments/docker-compose.yml` | 配置最简单 | 破坏开发模式，违反用户约束 | 否 |
| B | 新增完整独立 HA compose | 不依赖 base compose merge | 启动命令不符合 overlay 要求，容易与 base 配置分叉 | 否 |
| C | 新增 overlay，覆盖服务依赖和环境变量，停用 base 单实例 | 满足 overlay 使用方式，保留开发模式 | 需要谨慎处理 compose 合并语义 | 是 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `deployments/docker-compose.ha.yml`。
- 对 base `minio` 与 `redis` 服务增加未默认启用的 profile，并清空宿主机端口与数据挂载，避免 HA 模式启动单实例。
- 新增 `minio1` 至 `minio4`，每个节点挂载两个数据目录，使用相同 distributed MinIO command。
- 新增 `minio-lb`，使用 nginx upstream 代理 4 个 MinIO 节点的 9000 端口，并对外暴露宿主机 9000。
- 覆盖 `minio-init`，依赖 `minio-lb` 并初始化 `codescalpel` bucket。
- 新增 `redis-master`、`redis-replica1`、`redis-replica2` 与 `redis-sentinel1` 至 `redis-sentinel3`。
- 覆盖 `server`、`worker`、`worker-java-runtime`、`worker-rust-runtime`、`generation-worker` 的 MinIO endpoint 和依赖。
- 覆盖 `server` 的 Redis endpoint 为 `redis-master:6379`，并等待 Redis HA 组件健康。
- 新增 `pgbouncer`，连接现有 `postgres`，但不改应用数据库配置。
- 新增 `deployments/docker-compose.ha.md` 记录使用方式。

### 3.2 选择理由

- overlay 方式满足用户指定启动命令。
- base compose 不变，开发环境不受影响。
- `!override` 能明确替换 `depends_on` 与端口等字段，避免 YAML 合并带来的旧依赖残留。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | 无 | 不改 Go 代码 |
| 接口 | 无 | 不改应用接口 |
| 配置 | 新增 HA compose overlay | 只新增 `deployments/docker-compose.ha.yml` |
| 部署 | 新增 MinIO HA、Redis Sentinel、PgBouncer | 生产/灰度可通过 overlay 启动 |
| 文档 | 新增 HA 文档与任务文档 | 记录启动、关闭、验证、限制 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 应用接口不变。

### 5.2 数据结构变更

- 无数据库结构变更。
- 新增容器数据目录:
  - `./.data/minio-ha/minio{1..4}-data{1..2}`
  - `./.data/redis-ha/master`
  - `./.data/redis-ha/replica1`
  - `./.data/redis-ha/replica2`

### 5.3 配置变更

- HA overlay 下 `MINIO_ENDPOINT=minio-lb:9000`。
- HA overlay 下 `REDIS_ENDPOINT=redis-master:6379`。
- PgBouncer 使用 6432 端口占位。

## 6. 兼容性影响

- 向后兼容: 开发模式继续只用 `deployments/docker-compose.yml`。
- 前端兼容: 无前端配置变更。
- 数据兼容: 不迁移单机 MinIO/Redis 数据；HA 使用新目录。
- 部署兼容: 需要 Docker Compose 支持 `!override`。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Sentinel 客户端未切换 | Redis 主从 failover 后应用不会自动通过 Sentinel 找新 master | 文档标注为本期限制，第二期再切客户端 | Sentinel `master` 状态、应用 Redis 连接错误 |
| MinIO LB 只暴露 API 9000 | Console 9001 不对外开放 | 本需求要求对外只暴露 9000 | `minio-lb` healthcheck、MinIO 节点 health |
| PgBouncer 未接入应用 | 不能立即降低应用直连 Postgres 数量 | 本期仅容量储备，不切流量 | PgBouncer `SHOW POOLS`、连接数 |
| 本机资源不足 | HA stack 启动失败或变慢 | 本地开发可不上 HA | 容器健康状态、Docker 资源使用 |

## 8. 回滚方案

### 8.1 回滚条件

- HA overlay 启动失败。
- HA overlay 影响生产/灰度应用连接。
- 需要恢复单机开发模式。

### 8.2 回滚步骤

1. 执行 `docker compose -f docker-compose.yml -f docker-compose.ha.yml down`。
2. 仅使用 `docker compose -f docker-compose.yml up -d` 启动开发模式。
3. 如需移除 HA 数据，手动清理 `deployments/.data/minio-ha` 与 `deployments/.data/redis-ha`。

### 8.3 回滚影响

- 回滚不会修改 Go 代码或 base compose。
- HA 模式写入的新 MinIO/Redis 数据不会自动迁移回单机目录。

## 9. 验证方案

### 9.1 构建验证

- 不涉及 Go 构建。
- 执行 `docker compose -f docker-compose.yml -f docker-compose.ha.yml config` 验证 compose 可解析。

### 9.2 测试验证

- 用户明确不做单测。

### 9.3 冒烟验证

- 文档提供启动后验证命令:
  - MinIO 4 节点健康。
  - Redis Sentinel quorum。
  - PgBouncer 可连接。

### 9.4 监控观察点

- MinIO 节点 healthcheck。
- `minio-lb` healthcheck。
- Redis master/replica/sentinel healthcheck。
- PgBouncer healthcheck 与连接池状态。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 只新增 HA overlay、HA 文档和任务交付文档。
- 需补充事项: 第二期再实现 Redis Sentinel 客户端接入和 PgBouncer 切流。
