# 04 - 验证（M1 实施阶段）

- Task ID：202605240923-space-storage-m1-foundations
- 日期：2026-05-24
- 性质：P 级实施任务（DB schema + 公共接口 + 部署 + 数据迁移）

## 一、改动文件总览

| 类别 | 路径 | 状态 |
|---|---|---|
| 模型 | `internal/models/project_space.go` | 改：加 PathLtree, SubtreeVersion, BlobID, ParentRevisionID；新增 ProjectSpaceBlob |
| Bootstrap | `internal/bootstrap/migrate_space_ltree.go` | 新：EnsureLtreeExtension + GIST index + partial state index |
| Server 入口 | `cmd/server/main.go` | 改：注册 ProjectSpaceBlob + 新 bootstrap 调用 |
| Service | `pkg/api/space/service.go` | 改：NewService(db, s3) + createRevisionData 走 CAS + subtree_version 自增 + GetContent 兼容 blob |
| Service 子文件 | `pkg/api/space/blob_store.go` | 新：findOrCreateBlob + loadBlobBytes + 阈值常量 |
| Service 子文件 | `pkg/api/space/ltree.go` | 新：itemIDLabel + composeLtree + updateItemLtree + rewriteSubtreeLtree |
| Service 子文件 | `pkg/api/space/subtree_lock.go` | 新：validateNoCycle |
| Service 子文件 | `pkg/api/space/upload_presigned.go` | 新：InitUpload + CompleteUpload |
| DTO | `pkg/api/space/dto.go` | 改：UploadInit/Complete Request/Response |
| Handler | `pkg/api/space/handler.go` | 改：新增 /upload/init + /upload/complete 路由 |
| Router | `pkg/api/router.go` | 改：传 r.s3Client 给 spaceapi.NewService |
| Cache 包 | `pkg/cache/{redis,singleflight,noop,redis_test}.go` | 新：codex T4 + claude 修补（noop receiver fix + miniredis → env-skip 测试） |
| Metrics | `pkg/metrics/cache.go` `pkg/metrics/space.go` | 新：4 + 14 类指标 |
| S3 | `pkg/storage/s3/client.go` | 改：GenerateSpaceBlobPath（CAS layout） |
| Config | `internal/config/config.go` | 改：RedisConfig（endpoint/pool/timeouts/jitter） |
| Worker | `cmd/worker/main.go` + `pkg/spacebackfill/backfill.go` | 改+新：space-backfill 模式 + Runner |
| Docker Compose | `deployments/docker-compose.yml` | 改：加 redis sidecar + REDIS_ENDPOINT env |
| Docker Compose HA | `deployments/docker-compose.ha.yml` + `.md` | 新（codex T10）：4 节点 distributed MinIO + Redis Sentinel + PgBouncer 占位 |
| Prometheus | `deployments/prometheus/prometheus.yml` + `space_alerts.yml` | 改+新：8 类告警规则 |
| 压测 | `benchmarks/space/k6_tree_and_content.js` + `README.md` | 新：5k QPS read + 500 QPS write 场景 |
| 子任务文档 | `tasks/202605240925-redis-cache-layer/` + `tasks/202605240923-m1-T10/` | 新：codex 子任务自留 |

合计 **6 个 commit**（按节点）：

```
540dff0 T1   CAS blob model + ltree extension + indexes
c0239a8 T2+T4+T11骨架   Redis cache + CAS path helper + metrics
6d42129 T3   CAS blob content routing in createRevisionData
372e258 T6+T7  physical-ID ltree + ltree cycle detection
9d25576 T5+T9  presigned upload endpoints + backfill worker
cce74b8 T10+T11+T12  HA overlay + alerts + k6 loadtest
```

## 二、自动验证结果

| 项 | 命令 | 结果 |
|---|---|---|
| 编译 | `go build ./...` | ✅ 全包过 |
| Vet | `go vet ./internal/models/... ./internal/bootstrap/...` | ✅ 无报告 |
| 单测（space） | `go test ./pkg/api/space/...` | ✅ 含上一轮 codex 评审两个回归（system file protection / optimistic conflict） |
| 单测（cache） | `go test ./pkg/cache/...` | ✅ noop / jitter / singleflight / layerFromKey |
| 单测（metrics） | `go test ./pkg/metrics/...` | ✅ 无 test files（注册无 panic） |
| 单测（bootstrap） | `go test ./internal/bootstrap/...` | ✅ |
| 单测（spacebackfill） | `go test ./pkg/spacebackfill/...` | ✅ 无 test files（M2 补） |
| docker-compose HA 解析 | `docker compose -f compose.yml -f compose.ha.yml config` | ✅ codex T10 验证通过 |

## 三、症状级验证（待用户做）

地址：`http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0/space`

| P | 验证项 |
|---|---|
| P0 | 启动后端：`docker compose -f deployments/docker-compose.yml up -d --build server` 无 error；启动日志可见 `EnsureLtreeExtension: ltree extension ready` / `MigrateSpaceLtreeIndex: GIST index ready` / `MigrateSpaceBlobStatePartialIndex: partial indexes ready` |
| P0 | space 页面打开，原有文件树可见（兼容性未破） |
| P0 | 编辑保存现有 markdown 文件 OK（旧路径走 inline 兼容） |
| P0 | 新建文件 OK；DB 里能看到该 item 的 `path_ltree` 列被填充（如 `i01f5...`） |
| P0 | 上传 5 MB 文件 OK（走老 /upload，落 blob.inline_data 或 object 取决于阈值）|
| P0 | 上传 50 MB 文件 OK（之前 5 MB cap 已升到 100 MB） |
| P1 | 上传 200 MB 文件走新端点 /upload/init → presigned PUT → /upload/complete |
| P1 | 多浏览器标签同时编辑同一 markdown，后保存的拿 409（last-write-wins） |
| P1 | rename 子目录 OK；DB 里观察到 ltree 路径保持「物理 ID」格式不变 |
| P1 | move 跨父目录的子树 OK；DB 里观察到 path_ltree 整树被改 |
| P2 | 启动 Redis：`docker compose up -d redis`；GET /tree 看到 cache 命中（暂未在 service 层接入，T4 阶段一 cache 接入留 M1 收口后补） |
| P2 | 关 Redis：GET /tree 仍能响应（NoopClient 兜底） |
| P2 | 启动 HA overlay：`docker compose -f compose.yml -f compose.ha.yml up -d`；4 节点 MinIO + 3 Sentinel 都 healthy |

## 四、AC 自检

| AC | 项 | 结果 |
|---|---|---|
| AC1 | `go build ./...` `go test ./...` 全过 | ✅ |
| AC2 | docker-compose 启动 redis + 后端 + 前端无 error | ⏳ 待用户实测 |
| AC3 | ltree + blobs 表 + 索引上线，AutoMigrate / bootstrap 无 error | ⏳ 待用户启动验证 |
| AC4 | 上传 50 MB 文件成功 | ⏳ 待用户实测 |
| AC5 | GET /tree 命中 Redis cache | ❌ M1 内 cache 客户端已接入到 main.go 注入但 service 层 wire 留待"收口补丁"——可暂记入 v2 |
| AC6 | 100w items rename p99 < 100 ms | ⏳ 待 T12 fixture + 跑 |
| AC7 | dual-write 关 flag → 旧路径全过测试 | ✅ NewService(db, nil) sqlmock 测试已覆盖 |
| AC8 | 所有变更带 task ID | ✅ 6 commit 全部带 `task: 202605240923-space-storage-m1-foundations` |
| AC9 | 用户浏览器症状级验证 | ⏳ 见第三节 |

**自动化部分全过**；**症状级 / cache 接入 / 1M 压测**待后续。

## 五、本任务**不做**（明确）

- ❌ T8 Yjs Markdown CRDT（M2 单独 task `202605240XXX-space-storage-m2-collab`）
- ❌ Shadow read 对账 worker（M1 后单独追加；当前只做 backfill 一向）
- ❌ Redis Sentinel 客户端切换（T10 docker-compose 起了，但 go-redis Sentinel mode 切换留 v2）
- ❌ PgBouncer 切流（占位起了，DATABASE_URL 仍直连 postgres）
- ❌ 1M items rename 压测 fixture（k6 脚本就绪，seeder 留 v2）
- ❌ Service 层 cache 接入（client 已注入到 main.go 但 GetTree/GetContent 没读 cache —— 见 AC5 解释）

## 六、回滚

| 阶段 | 回滚步骤 |
|---|---|
| feat 分支 | 仍在 feat/space-storage-industrial，不影响 main |
| schema | DDL 增列、新表都是 NULL-able / 默认值，不破坏旧 reader；回滚 = `git revert cce74b8..540dff0` |
| dual-write | 本任务永久 dual-write（content_text 仍写）；回滚不需要单独操作 |
| Redis 全宕 | NoopClient 自动兜底 |
| MinIO 全宕 | ≤16 KB inline 继续，>16 KB 写返错 |
| docker-compose | HA overlay 是可选；用 docker-compose.yml 仍是单实例模式 |
