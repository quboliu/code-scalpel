# 01 需求分析

## 文档信息

- Task ID: 202605240923-m1-T10
- 需求标题: HA 升级 docker-compose overlay
- 日期: 2026-05-24
- 负责人: Codex
- 关联需求/工单: T10

## 1. 需求背景

当前 `deployments/docker-compose.yml` 保留单机开发模式，其中 MinIO 与 Redis 都是单实例部署。T10 需要新增一套面向生产或灰度环境的 HA 拓扑，但不能破坏开发模式，也不能修改 Go 代码或既有 compose 文件。

## 2. 目标与非目标

### 2.1 目标

- 新增 `deployments/docker-compose.ha.yml`，作为 `docker-compose.yml` 的 overlay 使用。
- 将 MinIO 升级为 4 节点、每节点 2 个数据挂载点的 distributed MinIO，并通过 nginx `minio-lb` 对外暴露 S3 API 9000。
- 将 Redis 升级为 1 主 2 从 3 Sentinel 的拓扑。
- 新增 PgBouncer 占位服务，但应用仍直连 Postgres。
- 新增 `deployments/docker-compose.ha.md`，说明用途、启动/关闭命令、验证方式和已知限制。
- 确保 `docker compose -f docker-compose.yml -f docker-compose.ha.yml config` 可解析无错误。

### 2.2 非目标

- 不修改 Go 代码。
- 不修改 `internal/config/config.go`，不切换 Sentinel 客户端配置。
- 不修改 `deployments/docker-compose.yml`。
- 不做单元测试。
- 不改变本地开发默认单机 compose 行为。

## 3. 输入与输出

### 3.1 输入

- 用户输入: T10 HA overlay 拓扑要求。
- 系统输入: 现有 `deployments/docker-compose.yml`。
- 依赖输入: Docker Compose v5.0.2 的 overlay 解析能力。

### 3.2 输出

- 部署输出: `deployments/docker-compose.ha.yml`。
- 文档输出: `deployments/docker-compose.ha.md`。
- 任务文档输出: `tasks/202605240923-m1-T10/` 下的流程文档与命令记录。

## 4. 影响范围

### 4.1 涉及模块

- Docker Compose 部署拓扑。
- MinIO、Redis、PgBouncer、应用服务的部署依赖与环境变量。

### 4.2 涉及接口

- 无应用 HTTP/API 接口变更。
- MinIO S3 API 对外仍使用宿主机 9000。

### 4.3 涉及配置

- 新增 HA overlay 配置文件。
- 通过 overlay 覆盖容器间 `MINIO_ENDPOINT` 与 `REDIS_ENDPOINT`。

### 4.4 涉及数据/存储

- 新增 HA 模式下的 MinIO 数据目录 `./.data/minio-ha/...`。
- 新增 HA 模式下的 Redis 数据目录 `./.data/redis-ha/...`。
- PgBouncer 不新增业务数据。

### 4.5 涉及部署/运维

- 新增生产/灰度环境启动命令。
- 新增健康检查和验证命令。

## 5. 约束条件

- 技术约束: 只新增部署文件和文档；不修改 base compose；overlay 必须能用 Docker Compose 正常合并。
- 兼容性约束: 开发模式继续使用原 `deployments/docker-compose.yml`。
- 安全/权限约束: 不引入新的鉴权代码，不改变现有凭证模型。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Compose overlay 无法删除 base service | 单实例 MinIO/Redis 可能与 HA 服务并存或端口冲突 | 中 | 在 overlay 中用 profile 停用 base 单实例，并用 `!override` 覆盖端口、依赖和环境变量 |
| 应用尚未支持 Redis Sentinel 客户端 | Redis 自动故障转移后应用不会自动重连到新主库 | 高 | 本期明确 `REDIS_ENDPOINT` 仍指向 `redis-master:6379`，作为已知限制记录 |
| PgBouncer transaction pooling 可能与 GORM 行为不兼容 | 过早切换可能导致连接语义问题 | 中 | 本期只启动 PgBouncer，占位不切流量 |
| MinIO 分布式模式本地资源占用更高 | 本机启动较慢或资源不足 | 中 | 文档说明本地开发可不上 HA |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 新增 HA overlay | 存在 `deployments/docker-compose.ha.yml`，且包含 MinIO 4 节点、Redis 1 主 2 从 3 Sentinel、PgBouncer |
| AC-2 | 保留开发模式 | `deployments/docker-compose.yml` 未被修改 |
| AC-3 | 应用依赖切到 HA 前端 | HA overlay 下应用 MinIO endpoint 指向 `minio-lb:9000`，Redis endpoint 指向 `redis-master:6379` |
| AC-4 | 文档完整 | 存在 `deployments/docker-compose.ha.md`，覆盖用途、启动、关闭、验证、限制 |
| AC-5 | Compose 可解析 | `docker compose -f docker-compose.yml -f docker-compose.ha.yml config` 通过 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需额外确认，按用户指定边界执行。
- 是否存在阻塞: 暂无。
