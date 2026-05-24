# 02 - 现状分析（M1 阶段）

- Task ID：202605240923-space-storage-m1-foundations
- 日期：2026-05-24

> 完整现状见 parent `tasks/202605240859-space-backend-storage-industrial-redesign/02-current-state.md`。本文件**只记录实施阶段补抽样后的新发现**，避免重复。

## 重大补抽样：原设计的若干前提已部分满足

| 设计假设 | 实际现状 | 影响 |
|---|---|---|
| 「MinIO 客户端要从零写」 | ❌ **`pkg/storage/s3/client.go` 已完整**（NewClient / EnsureBucket / Upload / Download / Presigned URL / Stat / Delete）；`config.MinIOConfig` 已完整 | T2 大半已完成，只需补 space 专用 CAS 路径 helper + boot 时 EnsureBucket |
| 「docker-compose 要加 minio」 | ❌ **minio 服务已起**（单实例，console-address 9001，bucket codescalpel） | T10 只需做 HA 升级（4 节点 distributed），不是从零加 |
| 「partial unique index 要补」 | ❌ **`bootstrap.MigrateSpaceItemPathIndex` 已 wire**（DROP 旧索引 + CREATE WHERE deleted_at IS NULL） | T1 不需做这步，直接跳到 ltree + blobs 表 |
| 「metrics 要从零搭」 | ❌ **`pkg/metrics/metrics.go` 已有 HTTP / Worker / S3 系列** | T11 只需扩 space_* + cache_* 子集 |
| 「go.mod 要加 minio 依赖」 | ❌ **`minio-go/v7 v7.0.98` 已在 go.mod**；prometheus 也在 | 不需加 |
| 「Redis 要新加依赖 + 服务」 | ✅ **完全没有**：go.mod 无 redis；docker-compose 无 redis；config 无 RedisConfig | T4 从零做（**已派 codex**）|

## ProjectSpaceItem / Revision 现状字段

`internal/models/project_space.go` 已读完整。关键字段：

- `ProjectSpaceItem`: 已有 `ParentID *uuid.UUID` / `Path string` / `StorageBackend string`（默认 'inline'）/ `CurrentRevisionID *uuid.UUID`
- `ProjectSpaceRevision`: 已有 `ContentText string` / `ObjectKey string`（预留未用）/ `SizeBytes int64` / `ChecksumSHA256 string` / `Encoding string`
- 4 个 enum 块齐全（ItemType / FileKind / Storage / Visibility / Source / ProfileRole / ProfileStatus / TranslationStatus / ProfileJob）

## 现存 main.go bootstrap 顺序（重要）

```
1. pgvector ext
2. MigrateTemplateColumnsToDiagramSet
3. RenameTemplateCategoriesTable
4. MigrateCardDeckToSkill
5. db.AutoMigrate(... 30+ models)
6. MigrateProfileCardJobs
7. MigrateSpaceItemPathIndex     ← partial unique index
8. DropLegacyTemplateTables
9. ensureVectorDim
10. EnsureDemoUser
```

我要插入的新 bootstrap 顺序（**在 AutoMigrate 之前 + 之后各加一段**）：

```
AutoMigrate 之前：
- EnsureLtreeExtension（CREATE EXTENSION）

AutoMigrate 之后（在 MigrateSpaceItemPathIndex 之前或之后）：
- MigrateSpaceLtreeColumns（加 path_ltree 列 + GIST index）
- MigrateSpaceBlobsPartialIndex（state partial index 因 GORM 表达不出）
```

## 路径下一步

| T | 谁主导 | 触点文件 |
|---|---|---|
| T1 DDL | claude | models/project_space.go + bootstrap 新文件 + main.go 注册 |
| T4 Redis | **codex（后台跑中）** | pkg/cache/* + config/config.go + docker-compose.yml |
| T2/T5 增量 | claude | pkg/storage/s3/client.go 加 helper + main.go 加 EnsureBucket |
| T3 内容路由 | claude | pkg/api/space/service.go (createRevisionData) |
| T5 端点 | claude | pkg/api/space/handler.go + dto.go |
| T6 ltree 切流 | claude | service.go + new helper |
| T7 子树锁 | claude | service.go (rename/move/delete) |
| T9 dual-write + Backfill | claude | service.go + 新 worker 包 |
| T10 HA docker-compose | codex（晚启动） | deployments/docker-compose*.yml |
| T11 metrics | claude（codex 已搭部分） | pkg/metrics + service.go 埋点 |
| T12 压测 | claude | benchmarks/ |

## 测试现状

- `pkg/api/space/service_test.go` 已有上一轮 codex 评审后补的两个测试（system file protection / optimistic lock conflict）
- 测试框架：`go test`（无 testify？grep 一下）
- 后端单测一般用 sqlmock / glebarez/sqlite

## 关键决策（在本任务范围内执行）

1. **ProjectSpaceBlob 模型加进 models 包**：和现有 project_space.go 平级位置或新建 project_space_blob.go
2. **CollabDoc 表 M1 不建**（M2 才用）：本阶段 path_ltree / blob 优先
3. **path_ltree 双写期**：`Path string`（保留）+ `PathLtree string`（新增，DB ltree 类型，GORM 用 string）；触发器或应用层双写
4. **bucket = 现有 codescalpel**：空间路径 prefix `space-blobs/{sha256[:2]}/{sha256[2:4]}/{sha256}`
