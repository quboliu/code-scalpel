# 03 - 方案设计（M1 实施阶段裁剪版）

- Task ID：202605240923-space-storage-m1-foundations
- 日期：2026-05-24

> 完整设计见 parent `tasks/202605240859-space-backend-storage-industrial-redesign/03-design.md`。本文件**仅记录实施阶段的具体落点 + 与设计的偏差**。

## 一、与 parent 设计的偏差（基于补抽样）

| 设计 | M1 落地调整 | 理由 |
|---|---|---|
| 新增 2 张表（blobs + collab_docs） | M1 只新增 **blobs**；collab_docs 留 M2 | M1 不上 Yjs |
| path_ltree 改 `path` 类型 | path 保留为 string；**新增 path_ltree 列**双写 | GORM 不能表达 ltree；用应用层双写更稳 |
| 用手写 SQL migration | **沿用现有 bootstrap 模式**（仿 MigrateSpaceItemPathIndex） | 项目已是 GORM AutoMigrate + bootstrap 补丁；不轻易引入新工具链 |
| Yjs 嵌入 Go 同进程 | **延后**到 M2 | 单独 task |
| Distributed MinIO 4 节点 + Sentinel | **T10 单独做** | M1 阶段先用现有单实例，T10 升级 |

## 二、T1 落地：DDL 补全

### 2.1 models 改动

`internal/models/project_space.go` 加：

```go
// 给 ProjectSpaceItem 新增字段
PathLtree         string  `gorm:"type:ltree;index" json:"path_ltree,omitempty"`  // GIST 用，DB 触发器或应用层双写
SubtreeVersion    int64   `gorm:"not null;default:0;index" json:"subtree_version"`

// 给 ProjectSpaceRevision 新增字段
BlobID            *uuid.UUID `gorm:"type:uuid;index" json:"blob_id,omitempty"`
ParentRevisionID  *uuid.UUID `gorm:"type:uuid;index" json:"parent_revision_id,omitempty"`
```

新增 model `ProjectSpaceBlob`（CAS）：

```go
type ProjectSpaceBlob struct {
    ID           uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
    SHA256       string     `gorm:"size:64;not null;uniqueIndex" json:"sha256"`
    SizeBytes    int64      `gorm:"not null;default:0;index" json:"size_bytes"`
    MimeType     string     `gorm:"size:128" json:"mime_type,omitempty"`
    StorageClass string     `gorm:"size:16;not null;default:'inline';index" json:"storage_class"` // inline | object
    InlineData   []byte     `gorm:"type:bytea" json:"-"`                                            // ≤ 16 KB
    ObjectKey    string     `gorm:"type:text" json:"object_key,omitempty"`
    ObjectETag   string     `gorm:"size:128" json:"object_etag,omitempty"`
    ObjectState  string     `gorm:"size:16;not null;default:'committed';index" json:"object_state"` // pending | committed | orphaned
    RefCount     int        `gorm:"not null;default:0" json:"ref_count"`
    CreatedAt    time.Time  `json:"created_at"`
    CommittedAt  *time.Time `json:"committed_at,omitempty"`
}

func (ProjectSpaceBlob) TableName() string { return "project_space_blobs" }
```

注册到 main.go AutoMigrate 列表。

### 2.2 bootstrap 新增

`internal/bootstrap/migrate_space_ltree.go`（新文件）：

```go
// EnsureLtreeExtension creates the ltree extension if missing. Must run BEFORE AutoMigrate.
func EnsureLtreeExtension(db *gorm.DB) error
// MigrateSpaceLtreeIndex installs GIST index on project_space_items.path_ltree. Runs AFTER AutoMigrate.
func MigrateSpaceLtreeIndex(db *gorm.DB) error
// MigrateSpaceBlobStatePartialIndex installs partial index for orphan GC scan. Runs AFTER AutoMigrate.
func MigrateSpaceBlobStatePartialIndex(db *gorm.DB) error
```

### 2.3 main.go 调用顺序

```
... pgvector ext
+ EnsureLtreeExtension                 ← 新增
... 其他 pre-AutoMigrate
db.AutoMigrate(... + ProjectSpaceBlob)
... MigrateSpaceItemPathIndex          ← 已有
+ MigrateSpaceLtreeIndex                ← 新增
+ MigrateSpaceBlobStatePartialIndex    ← 新增
```

## 三、T2/T5 增量

`pkg/storage/s3/client.go` 加：

```go
// GenerateSpaceBlobPath returns the CAS-style key for a space blob.
// Layout: space-blobs/{sha256[:2]}/{sha256[2:4]}/{sha256}
func GenerateSpaceBlobPath(sha256Hex string) string {
    return fmt.Sprintf("space-blobs/%s/%s/%s", sha256Hex[:2], sha256Hex[2:4], sha256Hex)
}

// PresignedMultipartInit / Complete（封装 multipart upload presign API）
// 必要时新加，否则用现有 GetPresignedUploadURL 单段也能撑 100 MB
```

`cmd/server/main.go` 启动时调 `s3Client.EnsureBucket(ctx)`（之前可能没调用就靠 docker compose minio-init 建 bucket）。

## 四、T3 内容路由

`pkg/api/space/service.go` 关键改造点：

- `createRevisionData()` 路径：根据 size 路由
  - size ≤ 16 KB：写 `ProjectSpaceBlob.InlineData`（bytea），`StorageClass='inline'`
  - size > 16 KB：流式 Upload 到 MinIO（`s3.GenerateSpaceBlobPath(sha256)`），`StorageClass='object'`, `ObjectState='pending'`
  - DB 事务成功后：单独 UPDATE `blobs SET object_state='committed', committed_at=now()`
- **dual-write 兼容**：feature flag `STORAGE_DUAL_WRITE` on 时，同时往 `revisions.content_text` 写小 inline 摘要
- 现有阈值常量 `maxInlineSpaceBytes = 1024*1024` → 改为 `16 * 1024`
- `maxSpaceUploadBytes = 5 * 1024 * 1024` → 改为 `100 * 1024 * 1024`（M1 路径）；T5 端点上限 2 GB（presigned 不经后端）

## 五、T4 Redis（codex 主做）

- 包 `pkg/cache/`，接口见 brief
- service 层接入：
  - `GetTree` 命中 `space:tree:{project_id}:v{subtree_version}` → cache hit
  - `GetContent` 命中 `space:rev:{revision_id}` → cache hit
  - 写后 AfterCommit 钩子：`subtree_version++` + DEL 旧 key
  - singleflight 防击穿

## 六、T5 端点

`pkg/api/space/handler.go` + `dto.go` 加：

- `POST /projects/:id/space/upload/init`：req `{sha256, size, mime_type}`；resp 命中 `{blob_id, kind:"hit"}` / 不命中 `{blob_id, kind:"miss", upload_url, upload_id, parts}`
- `POST /projects/:id/space/upload/complete`：req `{blob_id, upload_id, parts:[{etag, part_number}]}`；resp `{blob_id, committed:true}`

## 七、T6 物理 ID ltree

- 应用层维护：item 创建时 `path_ltree = parent.path_ltree + '.' + id_label`（id_label = item id 去横线）
- rename：只改 display_name + path 字符串；path_ltree **不变**
- move：批量 UPDATE `path_ltree = NEW_PARENT_LTREE || subpath(path_ltree, nlevel(OLD_PARENT_LTREE))`

## 八、T7 子树锁

`pkg/api/space/service.go` 的 rename/move/delete 全包：

```go
tx.Set("gorm:query_option", "FOR UPDATE").
    Where("project_id = ? AND path_ltree <@ ?", projectID, srcPath).
    Find(&subtree)
// Go 内存校验 target_path 不包含 src_path 前缀
// 执行操作
```

## 九、T9 dual-write + Backfill + Shadow

- feature flag `STORAGE_DUAL_WRITE` / `STORAGE_PROJECT_CANARY`（CSV 形式）
- Backfill worker：`cmd/worker/space-backfill/main.go` 新建（或集成进现有 worker），扫旧 revisions 搬大文件到 blobs
- Shadow read 用 sample rate（1% 流量）做后台比对

## 十、T10 HA（codex 晚启动）

- 改 docker-compose：单 minio → 4 节点 distributed + Erasure 4+2
- 加 redis-sentinel x3
- 加 PgBouncer 占位（postgres 单实例不动）

## 十一、T11 metrics + T12 压测

- T11：`pkg/metrics/space.go` 新建，space_* 系列；service 各端点埋点
- T12：`benchmarks/space/` 新建 k6 脚本

## 十二、回滚

| 阶段 | 回滚 |
|---|---|
| 切到新分支后 schema 改了不能回 main | feat 分支独立，main 不受影响 |
| dual-write 期任何问题 | 关 `STORAGE_DUAL_WRITE` flag，路径回旧 |
| Redis 全宕 | NoopClient 兜底（不报错） |
| MinIO 全宕 | 16 KB inline 路径继续；大文件 503 + retry |
| ltree 索引建错 | DROP INDEX；path 字符串依然能用 LIKE |

## 十三、commit 节奏

按下面节点串行 commit + push：

1. ✅ M1 task 01/02/03 doc + 派 codex brief
2. T1 DDL（models + bootstrap + main.go register）
3. T4 Redis pkg（codex 交付后整合）
4. T2/T5 增量（s3 helper + EnsureBucket）
5. T3 内容路由（service 改造 + 单测）
6. T5 端点（handler + dto + 前端最小适配）
7. T6 ltree（path_ltree 双写 + 索引切流）
8. T7 子树锁（service rename/move/delete 全包）
9. T9 dual-write + Backfill worker（feature flag）
10. T10 HA（codex）
11. T11 metrics + 告警
12. T12 压测脚本 + 跑一轮
13. M1 04/05/commands 收口
