# Claude 独立设计：Space 后端存储工业级方案

> 风格：松耦合 + 阶段化推进 + 保守迁移。先解决"不可用"，再追"协作"。

## 一、总览（300 字内）

把 Space 拆成 **3 层 + 1 边车**：

- **Plane A 元数据层**：PostgreSQL 主从（继续，但树结构 path 字段换 `ltree`，子树查询走 GiST 索引）
- **Plane B 内容层**：MinIO（S3 兼容）+ Postgres LO/inline 双备份；`storage_backend` 字段真正落地，按 size + kind 路由
- **Plane C 缓存层**：Redis Cluster（cache-aside 模式），缓存 tree snapshot + 热文件内容 + presigned URL
- **Sidecar 协作平面**：Hocuspocus / Yjs 服务（独立 Go 进程或 Node 进程），WS 长连接，**仅 Markdown 启用 CRDT**；其他 file_kind 走"广播 + presence + 乐观锁"

迁移策略：**dual-write + 按 project 灰度**。零停机，可回滚到 inline-only。

## 二、八维设计

### 1. 数据模型

| 改动 | 现状 → 改后 |
|---|---|
| `project_space_items.path` | `string TEXT` → `ltree`（PG 原生类型，深度无上限，前缀/子树 O(log n)） |
| `project_space_items` 加列 | `+ depth int`（冗余，便于 ORDER BY） / `+ size_bytes int64`（冗余 latest revision）/ `+ blob_ref_count int`（GC 用） |
| `project_space_revisions` 拆 | 元信息保留；`content_text TEXT` → 仅 ≤16 KB inline；`object_key` 真正使用；新增 `+ blob_id uuid`（关联独立 blob 表） |
| 新表 `space_blobs` | `(id, storage_backend, object_key, size_bytes, sha256, content_type, ref_count, created_at)`；**去重**：相同 sha256 复用，引用计数 GC |
| 新表 `space_collab_doc` | 仅 markdown 用：`(item_id PK, ydoc_snapshot BYTEA, snapshot_version int, updated_at)`，存 Yjs binary update |
| 唯一索引修正 | `(project_id, path)` → partial `WHERE deleted_at IS NULL`（补 codex 阻塞 #2） |
| 新增 GiST | `CREATE INDEX ON project_space_items USING GIST (path)` —— ltree 子树查询核心 |

**为什么 ltree 而非物化路径自管理？** Postgres 原生类型，`@>` `<@` 操作符走索引，rename 子树不用 LIKE 全表扫，社区成熟。

### 2. 内容存储（多阈值路由）

```
size <= 16 KB           → inline content_text（TOAST 友好，read-amplification 极低）
16 KB < size <= 100 MB  → MinIO 普通 PUT，存 space_blobs
size > 100 MB           → MinIO multipart upload + presigned URL（前端直传，绕过后端转发）
任何 size 的二进制      → 一律走 MinIO（不论大小）
```

object key 布局（便于运维 / 分片）：

```
space/{project_id_hex[:2]}/{project_id_hex[2:4]}/{project_id}/{sha256[:2]}/{sha256}
```

前两级 prefix 用 project_id hash 做 4096 桶（MinIO 友好），后两级用内容 sha256 做去重。

**为什么 MinIO 不直接 PG bytea/LO？**

- bytea：>1 MB 触发 TOAST，VACUUM 噩梦，备份膨胀
- Large Object：API 难用，多端难协作
- MinIO：S3 协议天然支持 presigned URL，前端可直传/直下，可横向扩 erasure coding，本地起单实例也行

### 3. 并发控制

| 场景 | 策略 |
|---|---|
| 单文件保存 | 现有 `base_revision_id` 乐观锁保留；冲突返回 409 + 服务端最新版本 |
| 子树 rename | 整棵子树 `SELECT ... FOR UPDATE OF parent` 锁 + advisory lock `pg_advisory_xact_lock(hash(project_id))`，避免两个 rename 并发交叉 |
| 子树 delete | 同上；删后 `space_blobs.ref_count--`，trigger GC |
| 多人同编 markdown | 走 Yjs CRDT 自动合并，乐观锁退化为「snapshot 版本号」 |
| 写放大限流 | 每 item 每秒最多 N 次 revision（per-item leaky bucket，Redis 实现），超出走 "merge into latest"（不创新 revision） |

### 4. 实时协作（分阶段）

**阶段 1（必做）**：
- 后端起 SSE 端点 `GET /projects/:id/space/events`，广播 item 增删改 + presence
- 前端订阅，收到 event 后让 use-space-file 决定 reload / 提示用户

**阶段 2（推荐做）**：仅 Markdown CRDT
- 引入 `hocuspocus` 或自研 Yjs WS 网关（独立进程，可水平扩）
- DB 持久化：每 N 秒 / 每 N 次编辑 snapshot 一次到 `space_collab_doc.ydoc_snapshot`
- 后端 `PUT /content` 仍然可用：会把当前 ydoc 转 markdown 写入 revision（"作品归档"语义）

**阶段 3（可选）**：drawio / excalidraw 走 CRDT 复杂度高，不在本轮范围。

### 5. 缓存层（Redis Cluster）

| 缓存对象 | Key | TTL | 失效策略 |
|---|---|---|---|
| 项目树快照 | `space:tree:{project_id}` | 60 s + 写操作主动 DEL | 写后失效（write-through）|
| 单文件 inline 内容 | `space:rev:{rev_id}` | 5 min | revision 不可变，永不失效，靠 LRU |
| presigned URL | `space:url:{blob_id}:{op}` | 5 min（短于 URL 本身有效期）| 自然过期 |
| profile-card 热点 | `space:profile:{project_id}:{role}` | 30 s | 生成 pipeline 完成后主动 SET |
| Presence 在线集 | `space:presence:{project_id}` | 30 s heartbeat | EXPIRE |

**一致性模型**：cache-aside；写路径先 DB 后 DEL（不 SET，避免脏数据）；读路径 MISS → DB → SETEX。

### 6. 高可用

| 组件 | 高可用方案 |
|---|---|
| PostgreSQL | streaming replication + 1 主 2 从；读路径优先打从库（GORM resolver）；写一律主库 |
| MinIO | erasure coding 4+2（生产）/ 单实例（开发）；可配 `MINIO_REPLICATION` 跨节点 |
| Redis | Sentinel 模式 1 主 2 从；或单实例 + 降级到 DB（cache miss 不致命）|
| Go 后端 | 真正无状态化（去掉任何 in-process 缓存 / session）；nginx 4 实例轮询 |
| Yjs 网关 | 按 item_id hash 路由（sticky session），单实例宕机时 reconnect 到新节点 + 从 DB snapshot 重建 ydoc |
| 限流 | 网关层 token bucket（per user / per project / per IP）；后端 per-item leaky |
| 降级 | object storage 不可达 → 读路径走最近 inline 版本（若有）；写路径返回 503 + 重试 hint |

### 7. 迁移路径（零停机 + 按 project 灰度）

**第 0 步**：DDL（GORM AutoMigrate + 手写 partial index SQL 补丁）
- 加 `space_blobs` 表、`ydoc` 表、ltree 列（与 path 双写期）
- 修 partial unique index

**第 1 步**：dual-write（feature flag `STORAGE_DUAL_WRITE=on`）
- 写路径同时写 inline + blob（小文件仍 inline；大文件走 blob 但仍尝试 inline 截断 16 KB 摘要）
- 读路径优先 blob，回退 inline
- 后台 worker 扫历史 revisions：`object_key=''` 且 `size > 16 KB` 的搬到 MinIO

**第 2 步**：灰度按 project 切（`STORAGE_PROJECT_WHITELIST=uuid1,uuid2,...`）
- 灰度 project 关闭 inline 写路径，仅写 blob
- 监控 24 h，对比错误率 / 延迟

**第 3 步**：全量切 + 关 dual-write

**第 4 步**：清理 inline 历史（保留 16 KB 摘要作 fallback）

**回滚**：任意阶段可关 `STORAGE_DUAL_WRITE` 退回 inline-only。第 3 步后回滚需要 worker 反向搬运。

### 8. 可观测

| 指标 | Tag | 阈值 |
|---|---|---|
| `space_request_duration_seconds{route,method,status}` | route | p99 > 500 ms 告警 |
| `space_revision_size_bytes` | file_kind | p99 > 50 MB 关注 |
| `space_blob_storage_bytes` | project_id top 100 | > 10 GB / project 告警 |
| `space_cache_hit_ratio` | layer (tree/content/url) | < 70% 告警 |
| `space_optimistic_conflict_total` | route | > 1/s 告警（可能协作未启用） |
| `space_yjs_active_docs` | - | 容量监控 |
| `space_object_storage_error_total` | op (get/put/del) | > 0.1% 告警 |
| `space_dual_write_drift_total` | - | 任何非 0 都告警（数据丢失） |

慢查询：PG 启用 `log_min_duration_statement=200ms`，space 表加专 dashboard。

日志结构化字段：`project_id` `item_id` `revision_id` `blob_id` `route` `latency_ms` `cache_layer` `storage_backend`。

## 三、推荐方案

**最优**：完整执行 Plane A+B+C + Sidecar，按阶段 1/2/3 推进。

**最小可工业级**（如果资源有限）：只做 Plane A（ltree）+ Plane B（MinIO，无 dedup）+ 基础 Redis 缓存。**不做 CRDT**。这个版本能扛 G1/G2/G3/G5/G6，G7 退化为「广播 + 乐观锁」。

## 四、风险与回滚

| 风险 | 缓解 |
|---|---|
| ltree 迁移期间 GORM 不识别 | 用 `text` 列 + `CREATE INDEX USING GIST (path::ltree)` 表达式索引，GORM 层维持 string |
| Yjs 网关单点 | sticky session + DB snapshot 重建；网关挂前端自动重连 |
| MinIO 凭证泄露 | 仅 server-to-server，presigned URL 短 TTL；不打全权限 key |
| dual-write drift | 后台 reconcile worker 周期对账 |
| Redis 雪崩 | TTL jitter + 单 key 互斥重建（singleflight） |

## 五、与现状的差异点清单

| 差异 | 现状 | 改后 |
|---|---|---|
| 数据库表数 | 4 | 6（+ space_blobs + space_collab_doc） |
| inline 阈值 | 1 MB | 16 KB |
| upload 阈值 | 5 MB | 100 MB（直传 1 GB） |
| 树 path 索引 | B-tree on (project_id, path) | + GIST on path::ltree |
| 子树查询 | LIKE 全表扫 | ltree `@>` operator |
| 唯一索引 | `(project_id, path)` 全量 | partial `WHERE deleted_at IS NULL` |
| 对象存储 | 无 | MinIO（dev 单实例，prod erasure） |
| 缓存 | 无 | Redis Cluster |
| 副本 | 无 | PG streaming repl + MinIO erasure |
| 协作 | 乐观锁 + last-write-wins | 阶段 1 SSE 广播；阶段 2 Markdown CRDT (Yjs) |
| 大文件 | 5 MB hard cap | 100 MB inline 路径 / 1 GB presigned |
| 内容去重 | 无 | sha256 + ref_count |
| 可观测 | 基础日志 | 8 类指标 + 结构化日志 + 慢查询 |
| docker-compose | postgres+app+web+neo4j | + minio + redis + (可选) hocuspocus |
