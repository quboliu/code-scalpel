# 02 现状分析

## 文档信息

- Task ID: 202605240923-m1-T10
- 需求标题: HA 升级 docker-compose overlay
- 日期: 2026-05-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `deployments/docker-compose.yml`
- 关键服务: `minio`、`minio-init`、`redis`、`postgres`、`server`、`worker`、`worker-java-runtime`、`worker-rust-runtime`、`generation-worker`
- 配置位置: compose service environment 与 depends_on

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `deployments/docker-compose.yml` | 单机开发模式 compose | 否，必须保持不变 |
| `deployments/docker-compose.ha.yml` | HA overlay | 是，新增 |
| `deployments/docker-compose.ha.md` | HA 使用说明 | 是，新增 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
server / worker / generation-worker
  -> postgres:5432
  -> minio:9000
  -> redis:6379
```

### 2.2 关键调用说明

- `server` 使用 `MINIO_ENDPOINT=minio:9000`、`REDIS_ENDPOINT=redis:6379`。
- `worker`、`worker-java-runtime`、`worker-rust-runtime`、`generation-worker` 使用 `MINIO_ENDPOINT=minio:9000`。
- `server` 的 `depends_on` 包含 `minio` 与 `redis`。
- worker 类服务的 `depends_on` 包含 `minio`。
- `minio-init` 当前依赖 `minio`，并对 `http://minio:9000` 设置 alias 与 CORS。

## 3. 当前实现机制

### 3.1 功能行为

- MinIO 为单实例，使用 `./.data/minio:/data`。
- Redis 为单实例，使用 `./.data/redis:/data`。
- Postgres 为单实例，应用直接通过环境变量连接。

### 3.2 关键逻辑

- compose 中服务发现依赖 Docker network `codescalpel` 的 service name。
- 应用通过环境变量读取 MinIO 和 Redis endpoint。
- base compose 使用宿主机端口 `9000`、`9001`、`6379` 对外暴露单实例服务。

### 3.3 已有保护/约束

- MinIO、Redis、Postgres、Neo4j 都已有 healthcheck。
- 应用服务通过 `depends_on.condition` 等待关键依赖健康。

## 4. 已知问题

- 单实例 MinIO 与单实例 Redis 不具备高可用能力。
- overlay 无法通过普通 YAML 合并自然删除 base service，需要显式用 profile 和 Compose override 标签处理。
- Sentinel 客户端切换尚未实现，Redis HA 在本期不能做到应用侧透明故障转移。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- 部署编排: Docker Compose。
- 存储: MinIO。
- 缓存: Redis。
- 数据库连接池占位: PgBouncer。

### 5.2 相关接口

- 无应用接口变更。
- MinIO S3 API 对外保留 9000。
- PgBouncer 对外可使用 6432，但本期应用不接入。

### 5.3 相关配置

- `MINIO_ENDPOINT`
- `REDIS_ENDPOINT`
- `depends_on`
- Compose service `ports`、`volumes`、`healthcheck`

### 5.4 相关表结构 / 存储结构

- 无数据库表结构变更。
- 新增 HA 数据目录，不迁移现有单机数据。

## 6. 上下游影响

### 6.1 上游依赖

- Docker Compose 需要支持 `!override` 合并标签。
- 需要 Docker 能拉取 MinIO、nginx、Redis、PgBouncer 镜像。

### 6.2 下游影响

- 使用 HA overlay 启动时，应用容器连接 `minio-lb:9000` 与 `redis-master:6379`。
- 不使用 HA overlay 时，开发模式不受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足 HA 要求。
- 主要缺口: MinIO 单节点、Redis 单节点、无 PgBouncer 占位、缺少 HA 使用文档。
- 后续设计重点: 只通过 overlay 新增和覆盖部署拓扑，不触碰 Go 代码与 base compose。
