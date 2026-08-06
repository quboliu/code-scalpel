# T10：HA 升级 docker-compose（你是 codex）

## 任务

把当前单实例 minio + 单实例 redis 升级到工业级 HA 拓扑。**只新增部署文件 + 文档**，不能改 Go 代码、不能改 `deployments/docker-compose.yml`（保留单机开发模式）。

## 范围

### 1. 新文件 `deployments/docker-compose.ha.yml`

作为 docker-compose.yml 的 overlay，启用方式：

```bash
docker compose -f docker-compose.yml -f docker-compose.ha.yml up -d
```

需要做的升级：

a. **Distributed MinIO 4 节点 + Erasure 4+2**：
   - 把现有 `minio` service 改成 4 个 service: `minio1`, `minio2`, `minio3`, `minio4`
   - command: `server http://minio{1...4}/data{1...2} --console-address ":9001"`
   - 每个 2 个挂载点（4 节点 × 2 disk = 8 disk → 4+2 EC）
   - 用 nginx LB（新增 `minio-lb` service）做前端聚合，对外只暴露 9000
   - 后端依赖从 `minio` 改为 `minio-lb`
   - bucket 仍是 `codescalpel`

b. **Redis Sentinel 1 主 2 从 3 哨兵**：
   - 把现有 `redis` 改成 `redis-master`, `redis-replica1`, `redis-replica2`
   - 加 `redis-sentinel1`, `sentinel2`, `sentinel3`
   - 后端连 sentinel（REDIS_ENDPOINT 暂保持指向 master:6379，第二期再切 sentinel 客户端）

c. **PgBouncer 占位**：
   - 新增 `pgbouncer` service，连后端的 postgres
   - 后端的 DATABASE_URL 仍指 postgres 直连（暂不切，因为 GORM 不一定兼容 transaction pooling）
   - 但 PgBouncer 起来作为容量储备，便于后续切

### 2. 新文件 `deployments/docker-compose.ha.md`

写明：
- 用途：HA 拓扑（生产 / 灰度环境）
- 启动命令
- 关闭命令
- 怎么验证：minio 4 节点都 healthy / redis sentinel quorum / pgbouncer 接入
- 已知限制：本地开发可不上 HA

### 3. 不改 `docker-compose.yml`（开发模式）

绝不动它。

## 不要做的事

- ❌ 不要改 Go 代码
- ❌ 不要改 `internal/config/config.go`（Sentinel 配置后续做）
- ❌ 不要做单测
- ❌ 不要破坏开发模式 docker-compose.yml

## 必做的事

- ✅ `docker compose -f docker-compose.yml -f docker-compose.ha.yml config` 必须解析无 error
- ✅ 注释清晰，每个 service 加 # task 202605240923-m1-T10 标记

## 沟通

- 完工后只回 "T10 done" 或描述阻塞
- 阻塞前先回

干吧。
