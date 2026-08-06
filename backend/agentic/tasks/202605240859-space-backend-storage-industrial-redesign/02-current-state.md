# 02 - 现状分析（Space 后端存储）

- Task ID：202605240859-space-backend-storage-industrial-redesign
- 日期：2026-05-24
- 数据来源：Explore subagent + 二次抽样验证（`internal/models/project_space.go` / `pkg/api/space/{handler,service}.go` / `cmd/server/main.go`）

## 一、数据模型（4 张表，GORM AutoMigrate 驱动）

> **重要事实**：本项目 schema 由 `cmd/server/main.go:101 db.AutoMigrate(...)` 驱动，`scripts/migrations/` 下 001-014 是 **历史 SQL**，space 相关的 4 张表 **没有对应的手写 SQL 迁移**。这意味着后续任何 DDL 调整都要走 AutoMigrate + 必要时手写补丁 SQL（partial index、`USING` 子句等无法被 GORM 表达）。

### 表 1：`project_space_items`（条目元数据）

`internal/models/project_space.go`:60-100

```go
ID                uuid.UUID         // PK
ProjectID         uuid.UUID         // unique(project_id, path) priority 1
OwnerID           uuid.UUID
ParentID          *uuid.UUID        // 邻接表父指针（可空）
Path              string TEXT       // unique(project_id, path) priority 2  ← 现状无 partial index
Name              string
ItemType          string            // "file" | "folder"
FileKind          string            // markdown/csv/graphviz/drawio/excalidraw/d2/image/svg/unknown
StorageBackend    string            // "inline" | "object"   ← 当前全部 "inline"
CurrentRevisionID *uuid.UUID
SourceKind        string
ProfileRole       string
Visibility        string
Metadata          datatypes.JSONMap
DeletedAt         gorm.DeletedAt    // 软删除
```

索引：`project_id`、`file_kind`、`owner_id`、`parent_id`、`extension`、`source_kind` 各一个 single-column index；复合唯一 `(project_id, path)`。

**已知陷阱**：`(project_id, path)` 唯一约束未与 `deleted_at IS NULL` 组合，软删除同名重建被挡（上一轮 codex 阻塞 #2，状态：设计已提，未落地 DDL）。

### 表 2：`project_space_revisions`（不可变版本链）

`internal/models/project_space.go`:108-128

```go
ID             uuid.UUID
ItemID         uuid.UUID         // index(item_id, version_no) priority 1
ProjectID      uuid.UUID
VersionNo      int               // index(item_id, version_no) priority 2
ContentText    string TEXT       // ← inline 内容字段（≤1 MB）
ContentMeta    datatypes.JSONMap
ObjectKey      string            // ← 预留字段，当前全部 ""
SizeBytes      int64
ChecksumSHA256 string
Encoding       string            // "utf-8" | "base64"
ChangeSummary  string
```

**关键阈值**（`pkg/api/space/service.go:25-26`）：

```go
const maxInlineSpaceBytes  = 1024 * 1024       // 1 MB inline content_text 上限
const maxSpaceUploadBytes  = 5 * 1024 * 1024   // 5 MB 上传总上限（>1MB 直接 413）
```

handler.go:84 `http.MaxBytesReader` 强校验；service.go:723 utf-8 inline 上限、:730 上传 base64 上限。

**结论**：当前实现是 inline-only。`ObjectKey` 是设计预留，**对象存储后端从未落地**——没有 S3/MinIO 客户端代码、没有 presigned URL endpoint、没有对应的写路径。

### 表 3：`project_space_profile_groups`（profile-card 多语言分组）

`internal/models/project_space.go`:132-152

- 唯一约束：`(project_id, profile_role)`
- 关联 zh / en 双语 item + 各自当前 revision
- 跟踪生成 pipeline 的 latest_session_id / latest_source_job_id

### 表 4：`project_space_profile_jobs`（生成任务）

`internal/models/project_space.go`:155-180

- 幂等：`IdempotencyKey` UNIQUE
- 分布式锁：`LeaseOwner` / `LeaseUntil`
- 状态：queued / generating / ready / failed
- 心跳：`LastHeartbeatAt`

## 二、API 路由（前缀 `/projects/:id/space`）

`pkg/api/space/handler.go:24`

| 方法 | 路径 | Handler | 当前实现简述 |
|---|---|---|---|
| GET | `/tree` | `GetTree` | 取全部 items，单边查权限，按 path 排序，前端建树 |
| GET | `/content` | `GetContent` | 读 `current_revision_id` 的 `content_text` |
| PUT | `/content` | `UpdateContent` | 乐观锁 `base_revision_id`，事务内插 revision + 更 item |
| POST | `/items` | `CreateItem` | 文件/目录建条目 + 初始 revision |
| POST | `/upload` | `UploadFile` | multipart 5 MB 上限，base64 编码进 TEXT |
| DELETE | `/items` | `DeleteItem` | LIKE 匹配子树软删 + 系统文件保护 |
| POST | `/items/rename` | `RenameItem` | 改 path/name/parent_id + 级联更后代 path |
| GET | `/items/:itemId/revisions` | `ListRevisions` | 版本分页 |
| GET | `/profile-card` | `GetProfileCard` | profile-card.md 内容 |
| GET | `/profile-card/status` | `GetProfileStatus` | 生成 pipeline 状态 |

## 三、并发控制

| 维度 | 现状 |
|---|---|
| 乐观锁 | `base_revision_id`（UpdateContent）、`expected_revision_id`（Delete / Rename）→ 不匹配 409 `space_conflict` |
| 悲观锁 | 无 `SELECT ... FOR UPDATE`；事务隔离靠 GORM 默认（read committed） |
| 子树批量 | rename 用 LIKE 匹配后代 path，批量 UPDATE，无锁定整棵子树（codex 阻塞 #3） |
| 协作 | last-write-wins，多人同编谁后到谁赢，无 CRDT / OT / 增量 diff |

## 四、目录 / 树结构

- **邻接表**：`parent_id` 指向父 item
- **冗余 path 字符串**：`profiles/resume.md` 形式，便于子树 LIKE / 唯一约束
- **建树位置**：前端取 flat 列表自建（service.go:61 按 path 排序）
- **子树定位**：`path LIKE 'profiles/%'`（service.go:371 `likeSubtreePrefix`）→ 全表扫描风险，未走专用 B-tree prefix index 或 GIN trigram

## 五、实时 / 缓存 / 副本

| 项 | 现状 |
|---|---|
| WebSocket / SSE | ❌ 无 |
| CRDT / OT | ❌ 无 |
| 多人光标 / 在线状态 | ❌ 无 |
| Redis 缓存 | ❌ 树/内容无缓存层 |
| DB 副本读写分离 | ❌ 单连接池打主库 |
| CDN 边缘 | ❌ |

## 六、部署 / 运行依赖

- **DB**：PostgreSQL（schema 全部 AutoMigrate）
- **对象存储**：未引入
- **缓存**：未引入
- **后端进程**：单 Gin 进程
- **前端**：Next.js SSR

`deployments/docker-compose.yaml` 仅起 postgres + 后端 + 前端 + neo4j（draw 用）。**没有 minio / redis / nats / kafka**。

## 七、上一轮设计已收敛（不再赘述）

`tasks/202605221327-space-module-redesign/` 解决的是**业务层**：

- 7 类编辑器 UI（markdown/csv/graphviz/drawio/excalidraw/d2/image）
- profile-card 一等公民 + 双语
- 乐观锁 + 级联 rename + 系统文件保护
- 5 条 codex 阻塞项（partial unique index、子树系统文件保护、级联、删除/移动乐观锁、markdown 有损保存）

**本轮聚焦"存储基础设施"**，与上一轮正交。

## 八、当前痛点总表

| # | 痛点 | 触发场景 | 现状影响 |
|---|---|---|---|
| P1 | 大文件不支持 | 用户上传 6 MB 图 / 10 MB markdown | 413 直接拒绝 |
| P2 | 内容全压 TEXT | 100 个文件 * 1 MB = 100 MB 进同一张表 | 单行 TOAST、整表 vacuum 慢、备份膨胀 |
| P3 | 树查询无缓存 | 同一 project 10 人并发开 space | 10 次穿 DB 全表扫 |
| P4 | 内容读取无缓存 | 同文档热点读 | 每次 SELECT 大 TEXT 字段 |
| P5 | 无协作 | 两人同编 profile-card | 后到的拿 409，要 reload，差体验 |
| P6 | 子树 LIKE 全表扫 | 大 project 深目录改名 | rename 慢，OPS 抖动 |
| P7 | 单实例后端 | 任何升级窗口 | 全站停摆 |
| P8 | 无水位 / 无指标 | 慢查询 / 热点 / 写放大 | 不可观测 |
| P9 | 凭证 + 数据耦合 | 后续要做导出 / 跨 region | 难拆分 |
| P10 | inline → object 迁移路径未设计 | 一旦要上 object，旧数据怎么搬？ | 阻塞演进 |

## 九、本轮设计必须正面回答的问题

1. **内容存储**：什么时候用 inline、什么时候用 object？阈值定多少？object 用什么协议（S3 / 本地 FS / IPFS）？
2. **树性能**：邻接表 + LIKE 是否换成 ltree / 物化路径 / nested set？
3. **乐观锁 + 协作**：是继续 last-write-wins，还是上 Y.js / Automerge CRDT，还是 OT？
4. **缓存层**：Redis 是否引入？缓存 key 设计 / 失效策略 / 一致性模型？
5. **高可用**：DB 副本 / 读写分离 / 故障切换怎么做？object 存储双副本 / 跨 AZ？
6. **高并发**：连接池 / 限流 / 热点 key 兜底（profile-card 高读）怎么扛？
7. **迁移 / 回滚**：现网 inline-only 数据如何零停机切到 hybrid？灰度按 project 怎么切？
8. **可观测**：哪些指标必须埋点？慢查询阈值？告警规则？
