# Docker Compose HA 拓扑

## 用途

`docker-compose.ha.yml` 是 `docker-compose.yml` 的高可用 overlay，适合生产或灰度环境验证。它保留开发模式 compose 不变，并在 HA 模式下启用：

- Distributed MinIO: 4 个节点，每个节点 2 个数据挂载点，通过 `minio-lb` 对外暴露 S3 API 9000。
- Redis HA: 1 主 2 从 3 Sentinel。
- PgBouncer: 连接 `postgres` 的容量储备服务，应用暂时不切流量。

本地开发可以继续只启动 `docker-compose.yml`，不需要启用 HA overlay。

## 启动命令

在 `deployments/` 目录执行：

```bash
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml up -d
```

## 关闭命令

在 `deployments/` 目录执行：

```bash
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml down
```

如需回到单机开发模式：

```bash
../../scripts/compose.sh -f docker-compose.yml up -d
```

## 验证方式

### Compose 配置解析

```bash
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml config
```

该命令必须无 error。

### MinIO 4 节点健康

```bash
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml ps minio1 minio2 minio3 minio4 minio-lb
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml exec minio1 mc admin info local
```

预期：

- `minio1`、`minio2`、`minio3`、`minio4` 都是 healthy。
- `minio-lb` 是 healthy。
- `codescalpel` bucket 已由 `minio-init` 创建。
- 对外 S3 API 仍通过宿主机 `http://localhost:9000` 访问。

### Redis Sentinel quorum

```bash
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml ps redis-master redis-replica1 redis-replica2 redis-sentinel1 redis-sentinel2 redis-sentinel3
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml exec redis-sentinel1 redis-cli -p 26379 sentinel master codescalpel-redis
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml exec redis-sentinel1 redis-cli -p 26379 sentinel sentinels codescalpel-redis
```

预期：

- `redis-master`、两个 replica、三个 sentinel 都是 healthy。
- `sentinel master codescalpel-redis` 返回 `quorum=2`。
- `sentinel sentinels codescalpel-redis` 能看到另外两个 Sentinel。

注意：本期应用的 `REDIS_ENDPOINT` 仍指向 `redis-master:6379`，Sentinel 客户端切换放到第二期。

### PgBouncer 接入

```bash
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml ps pgbouncer
../../scripts/compose.sh -f docker-compose.yml -f docker-compose.ha.yml exec postgres psql "postgresql://postgres:postgres@pgbouncer:6432/codescalpel" -c "SHOW POOLS;"
```

预期：

- `pgbouncer` 是 healthy。
- `SHOW POOLS;` 能返回连接池信息。

注意：应用的数据库连接仍直连 `postgres:5432`，暂不切到 PgBouncer，避免 GORM 与 transaction pooling 语义不兼容风险。

## 已知限制

- 本地开发可不上 HA，继续使用 `../../scripts/compose.sh -f docker-compose.yml up -d`。
- Redis Sentinel 已部署，但应用尚未使用 Sentinel 客户端；Redis 主库故障后，应用不会自动通过 Sentinel 发现新主库。
- PgBouncer 只是容量储备，本期不承载应用流量。
- HA 模式使用新的 MinIO 与 Redis 数据目录，不会自动复用单机开发目录的数据。
- MinIO console 9001 未对外暴露，HA overlay 对外只暴露 S3 API 9000。
