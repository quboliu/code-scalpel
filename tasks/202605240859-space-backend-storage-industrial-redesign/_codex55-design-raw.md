# Space 后端存储工业级设计（代号：codex55）

## 一、总览（300 字内）

推荐路线：**PostgreSQL 继续做主元数据与强一致事务中心，MinIO 做自托管对象存储，Redis 做读缓存/协作 presence/短锁，Y.js 做 Markdown 协作层，PostgreSQL logical/trigger outbox 做缓存失效与异步迁移驱动**。

核心取舍是：不把 PostgreSQL 当大文件仓库，不把 Redis 当真相源，不把对象存储当事务库。Space item 的目录树、权限、版本、锁、内容指针仍由 PostgreSQL 裁决；小内容 inline，大内容 object；tree 查询从邻接表 + LIKE 升级到 **closure table / materialized path 双轨**，读路径缓存 project tree snapshot；写路径用乐观锁、子树版本、短租约锁防脏写；协作只先覆盖 Markdown，二进制文件不做 CRDT。

这不是最轻方案，但能正面覆盖 100 万 items/project、GB 文件、5k QPS 读、500 QPS 写、多人同步与可观测要求。

---

## 二、八维设计

## 1. 数据模型

### 明确选择

保留现有 4 表语义，但拆清楚三类职责：

- `project_space_items`：树节点与文件元数据，不再存大内容。
- `project_space_revisions`：版本元数据 + 内容指针，不直接承载大 TEXT。
- 新增 `project_space_contents`：内容存储索引，统一描述 inline/object。
- 新增 `project_space_tree_closure`：子树查询加速。
- 新增 `project_space_locks`：显式记录目录/文件短租约锁。
- 新增 `project_space_outbox`：缓存失效、对象清理、迁移任务、索引任务。

建议表结构方向：

```sql
project_space_items
- id
- project_id
- parent_id
- name
- item_type              -- dir/file/profile/card 等
- path_key               -- 规范化路径，不再用于主查询
- depth
- sort_key
- current_revision_id
- subtree_version        -- 子树变更版本，rename/move/delete 时递增
- item_version           -- 单节点元数据版本
- deleted_at
- created_at
- updated_at

project_space_revisions
- id
- project_id
- item_id
- revision_no
- base_revision_id
- content_id
- content_hash
- content_size
- author_id
- change_kind            -- create/update/rename/move/delete
- created_at

project_space_contents
- id
- project_id
- item_id
- revision_id
- storage_class          -- inline / object / externalized_pending
- mime_type
- encoding
- size_bytes
- sha256
- inline_text            -- 小文本
- object_bucket
- object_key
- object_etag
- object_version_id
- object_state           -- pending/committed/orphaned/deleted
- created_at

project_space_tree_closure
- project_id
- ancestor_id
- descendant_id
- depth

project_space_locks
- id
- project_id
- lock_scope             -- item/subtree/project
- item_id
- owner_id
- lease_token
- expires_at
- fencing_token
- created_at
- refreshed_at
```

### 索引建议

```sql
-- item 主读写
(project_id, parent_id, deleted_at)
(project_id, current_revision_id)
(project_id, path_key) unique where deleted_at is null
(project_id, updated_at desc)

-- revision
(project_id, item_id, revision_no desc) unique
(project_id, item_id, created_at desc)
(content_hash)

-- content
(project_id, item_id, revision_id) unique
(storage_class, object_state)
(sha256)

-- closure
(project_id, ancestor_id, depth, descendant_id)
(project_id, descendant_id, ancestor_id)

-- locks
(project_id, lock_scope, item_id)
(expires_at)
```

如果坚持 path 查询，可使用 PostgreSQL `ltree` 或 `pg_trgm` 作为过渡，但最终不建议继续依赖 `LIKE 'prefix/%'` 做主路径。

### 理由

- 100 万 items/project 下，邻接表递归和 LIKE 子树查询都会变成热点。
- closure table 能把“查某节点子树”稳定变成索引范围扫描。
- 内容从 revision 拆出后，元数据扫描不会被大 TEXT 膨胀拖慢。
- outbox 让 DB 事务和 Redis/MinIO 副作用解耦，避免双写不一致扩大。

### 取舍

- closure table 写放大明显，move 大目录时成本高。
- 为了高 QPS tree，接受写复杂度增加。
- 如果目录 move 极频繁，可补一个异步 subtree rebuild，但读一致性会变复杂。

---

## 2. 内容存储

### 明确选择

采用 **hybrid storage**：

| 内容大小 | 存储方式 |
|---|---|
| `<= 64 KB` 文本 | PostgreSQL inline |
| `64 KB - 100 MB` | MinIO object，后端流式上传 |
| `>= 100 MB` | MinIO multipart upload |
| `>= 1 GB` | 必须 multipart + 后端只管签发/完成，不把全量内容进内存 |

对象存储使用 **S3-compatible API**，自托管首选 **MinIO**。

路径布局：

```text
space/
  project/{project_id}/
    item/{item_id}/
      rev/{revision_id}/
        content-{sha256-prefix}-{size}
```

示例：

```text
space/project/42/item/884/rev/991/content-a3f09c2e-104857600
```

上传协议建议两种模式：

1. 普通文件：后端接收 stream，边读边算 sha256，边上传 MinIO。
2. 大文件：后端创建 multipart session，客户端分片直传 MinIO，后端完成 multipart 并落库 revision。

凭证规则：

- MinIO root/access key 只走 env/secret。
- 客户端不接触长期凭证。
- 预签名 URL 短 TTL，例如 5-15 分钟。

### 理由

- PostgreSQL 不适合存 100 MB/1 GB 内容，TOAST、vacuum、备份恢复都会恶化。
- S3-compatible 协议生态成熟，MinIO 可 docker-compose 自托管。
- 小文本 inline 可以降低一次对象存储往返，改善普通 Markdown/JSON 的延迟。

### 取舍

- hybrid 带来 GC、对象孤儿清理、DB/object 一致性问题。
- multipart 复杂度较高，但这是 ≥1 GB 不报错的必要条件。
- inline 阈值不设 1 MB，而收缩到 64 KB，是为了保护 DB 热表和缓存效率。

---

## 3. 并发控制

### 明确选择

采用三层并发控制：

1. **文件级乐观锁**：继续使用 `base_revision_id`，所有 PUT 必须携带。
2. **子树 fencing lock**：rename/move/delete subtree 时申请短租约锁。
3. **revision compare-and-swap**：更新 `current_revision_id` 时带条件。

写入伪流程：

```text
PUT /content
1. 读取 item.current_revision_id
2. 校验 base_revision_id == current_revision_id
3. 创建 content/object
4. 创建 revision
5. update item
   set current_revision_id = new_revision_id,
       item_version = item_version + 1
   where id = item_id
     and current_revision_id = base_revision_id
6. 若 update rows = 0，返回 409 conflict
```

子树操作：

```text
rename/move/delete subtree
1. acquire lock(project_id, subtree root item_id, ttl=30s)
2. fencing_token 递增
3. 校验 subtree_version 未变化
4. 执行 closure/path/item 更新
5. subtree_version 递增
6. 释放或等待 TTL 过期
```

防脏写策略：

- 所有写 API 必须带 `base_revision_id` 或 `If-Match`。
- 对 stale revision 写入返回 `409`，附带 latest revision。
- 大文件上传完成前 revision 不可见，content 状态为 `pending`。
- 只有 DB transaction commit 后，object 才标记 committed。
- object 已上传但 DB 失败，进入 orphan GC。

### 理由

- 乐观锁适合普通文件编辑。
- 子树 rename/move/delete 影响范围大，必须避免与子孙节点写入交错。
- fencing token 防止过期锁持有者继续提交旧操作。

### 取舍

- 子树锁会降低大目录 move 时并发。
- 不做全局分布式事务，接受短时间 orphan object，由后台清理。
- 对二进制文件不解决语义合并，只保证不丢写、不脏写。

---

## 4. 实时协作

### 明确选择

做 **Y.js for Markdown CRDT**，不做全文件 CRDT，不做 OT。

覆盖范围：

- Markdown 文档多人编辑。
- 多人查看实时同步。
- 多人光标/presence。
- 二进制文件、图片、大附件只广播 revision 更新，不做 CRDT。

组件：

- 后端新增 collaboration hub，可先嵌入 Go 进程，后续拆独立服务。
- Redis Pub/Sub 或 Streams 做多实例广播。
- PostgreSQL 存 checkpoint/snapshot。
- WebSocket/SSE：编辑用 WebSocket，普通 tree/content 变更通知可 SSE。

数据：

```text
space_collab_docs
- project_id
- item_id
- y_snapshot
- snapshot_revision_id
- vector_clock
- updated_at

space_collab_updates
- project_id
- item_id
- seq
- y_update_binary
- author_id
- created_at
```

### 理由

- Y.js 在 Web 协作编辑生态成熟，Markdown 文本适配度高。
- OT 需要服务端强语义转换，设计和测试成本更高。
- 仅广播只能解决“别人改了我知道”，不能解决多人同编无丢失。

### 取舍

- Y.js 引入二进制 update、snapshot compact、协议状态管理，后端复杂度上升。
- 只对 Markdown 做 CRDT，范围可控。
- 对超大 Markdown 需要定期 snapshot compact，否则 update log 会膨胀。

---

## 5. 缓存层

### 明确选择

引入 **Redis**，但只做缓存、presence、短租约辅助，不做真相源。

缓存对象：

```text
space:tree:{project_id}:v{subtree_version}
space:item:{project_id}:{item_id}
space:content-meta:{project_id}:{item_id}:{revision_id}
space:content-inline:{project_id}:{item_id}:{revision_id}
space:children:{project_id}:{parent_id}:v{item_version}
space:presence:{project_id}:{item_id}
space:lock:{project_id}:{scope}:{item_id}
```

缓存策略：

- tree/content GET：cache-aside。
- 写入成功：DB transaction commit 后写 outbox。
- outbox worker 发布 invalidation。
- key 使用版本号，优先“版本换 key”而不是主动 delete。
- 热点 tree 可缓存完整 snapshot 或分层 children cache。
- inline content 可缓存，object 大内容不进 Redis，只缓存元数据和 presigned URL 短结果。

一致性模型：

- 元数据读：默认 read-your-write 依赖 DB；普通读允许秒级最终一致。
- 写后返回新 revision，客户端按 revision 读可绕过旧缓存。
- Redis 故障：直接读 DB/object，限流降级。

### 理由

- 5k QPS GET tree+content p99 < 50ms，纯 DB 很难稳定。
- Redis 可以吸收 tree snapshot、children list、presence。
- 版本化 key 比复杂失效更可靠。

### 取舍

- Redis 宕机时 p99 会退化，但服务不能整体不可用。
- cache-aside 有短暂旧读，需要通过 revision/version 规避关键路径。
- 大项目完整 tree snapshot 可能很大，需要分页 tree 或分层 children cache。

---

## 6. 高可用

### 明确选择

自托管 HA 组合：

- PostgreSQL：primary + replica，Patroni/repmgr 管理故障切换。
- 读写分离：强一致读走 primary，普通 GET 可走 replica。
- MinIO：distributed MinIO，多盘多节点 erasure coding。
- Redis：Redis Sentinel 或 Redis Cluster。
- 后端：多实例无状态，WebSocket 协作实例通过 Redis 广播。
- 网关：Nginx/HAProxy 做负载均衡。
- 降级：缓存失败直读 DB，对象存储失败禁用大文件写，inline 小文本仍可写。

目标 G4 的现实解释：

“DB / object / cache 任一宕机不影响读写”在严格意义上不可能完全成立，因为 DB primary 和 object write 都是关键依赖。可实现的是：

- Redis 宕机：读写继续，性能降级。
- PostgreSQL primary 宕机：分钟级 failover，期间短暂写不可用，读可走 replica。
- MinIO 单节点/单盘宕机：distributed MinIO 保持读写。
- 整个 MinIO 集群不可用：小 inline 文件继续读写，大文件读写降级失败。
- DB 整体不可用：只允许缓存命中的只读降级，不承诺写。

### 理由

- PostgreSQL 仍是主存，必须有副本和 failover。
- MinIO distributed 才能谈对象存储 HA。
- 后端无状态化是水平扩展基础。

### 取舍

- docker-compose 可启动开发/小规模版，但真正 HA 需要多节点部署。
- 读 replica 会有复制延迟，强一致读不能默认走 replica。
- “任一宕机不影响读写”需要拆成依赖级别，否则是不可兑现指标。

---

## 7. 迁移路径

### 明确选择

采用 **expand → dual write → backfill → shadow read → cutover → cleanup**，按 project 灰度。

阶段：

1. **Expand schema**
   - 新增 content 表、closure 表、lock/outbox 表。
   - 旧 API 行为不变。

2. **Dual write**
   - 新写入同时写旧 revision inline 字段和新 content 指针。
   - object 写入先只对灰度 project 开启。

3. **Backfill inline-only**
   - 扫描旧 revision。
   - `<=64KB` 写入 `project_space_contents.inline_text`。
   - `>64KB` 上传 MinIO，写 object pointer。
   - 记录迁移状态和 hash 校验。

4. **Shadow read**
   - 读请求仍返回旧路径结果。
   - 后台并行读新路径，比对 size/hash/revision。
   - 差异写入审计日志，不影响用户。

5. **Project cutover**
   - feature flag：`space.storage.hybrid.enabled.project_ids`。
   - 单 project 切新读路径。
   - 观察 24-72 小时。

6. **Stop old writes**
   - 新 revision 只写 content 指针。
   - 旧 inline 字段进入只读兼容。

7. **Cleanup**
   - 删除旧大 TEXT 或保留只读归档窗口。
   - orphan object GC。

回滚：

- 灰度 project 发现问题，关闭 hybrid read flag。
- dual write 阶段可立即回旧 inline。
- 若已经 object-only，则回滚需依赖 content pointer 读 object，不可简单回旧字段。
- 因此 cutover 前必须完成旧字段保留期，例如 30 天。

### 理由

- 零停机迁移必须兼容旧读写。
- 按 project 灰度符合 Space 数据天然租户边界。
- shadow read 能在用户无感路径上验证一致性。

### 取舍

- dual write 期间写放大、存储翻倍。
- 回滚窗口需要额外存储成本。
- backfill 会对 DB/object 施压，必须限速。

---

## 8. 可观测

### 明确选择

必须建立四类观测：API、DB、object、协作。

API 指标：

```text
space_api_requests_total{route,method,status}
space_api_duration_ms_bucket{route,method}
space_tree_items_returned{project_id_bucket}
space_content_size_bytes_bucket{storage_class}
space_write_conflicts_total{reason}
space_upload_failures_total{phase}
```

DB 指标：

```text
space_db_query_duration_ms{query_name}
space_db_slow_queries_total{query_name}
space_revision_cas_conflicts_total
space_closure_rebuild_duration_ms
space_outbox_lag_seconds
space_backfill_lag_items
```

Object 指标：

```text
space_object_put_duration_ms
space_object_get_duration_ms
space_object_multipart_active_total
space_object_orphan_total
space_object_hash_mismatch_total
```

协作指标：

```text
space_collab_sessions_total
space_collab_active_users{project_id_bucket}
space_collab_update_lag_ms
space_collab_snapshot_size_bytes
space_ws_disconnects_total{reason}
```

日志必带字段：

```text
request_id
project_id
item_id
revision_id
base_revision_id
current_revision_id
user_id
route
storage_class
content_size
object_key
lock_token
fencing_token
cache_hit
db_query_name
duration_ms
error_code
```

慢查询阈值：

- API p95 预警：目标 p99 的 60%。
- tree 查询：>50ms 记录 warning，>100ms error。
- content metadata：>20ms warning。
- object GET/PUT：>200ms warning，>1s error。
- DB 单查询：>50ms warning，>200ms error。
- closure move/rebuild：按 subtree size 分桶记录。

告警规则：

- `GET /tree` p99 > 50ms 持续 5 分钟。
- `PUT /content` p99 > 200ms 持续 5 分钟。
- 409 conflict 比率异常升高。
- outbox lag > 60s。
- object orphan 增长持续 15 分钟。
- Redis miss ratio > 80% 且 DB QPS 飙升。
- replica lag > 5s。
- MinIO write error > 1%。
- collab update lag > 2s。

### 理由

- 当前痛点包含不可观测，必须把“慢在哪里”拆到 route/query/object/cache。
- 写冲突、锁等待、outbox 延迟是 Space 的核心健康信号。
- 没有 revision/base_revision 日志，冲突问题无法定位。

### 取舍

- 高基数字段不能直接全量进 Prometheus label，`project_id` 应分桶或只进日志。
- DEBUG 级别可记录 object_key，指标层不记录。
- 观测会增加少量延迟，但这是工业级系统的必要成本。

---

## 三、推荐方案

我推荐最强方案是：

**PostgreSQL 元数据强一致 + MinIO hybrid content + Redis 版本化缓存 + closure table 子树索引 + Y.js Markdown 协作 + outbox 驱动失效/迁移。**

关键原则：

1. **DB 不存大内容**
   - PostgreSQL 只保留小 inline 和内容指针。
   - 大文件全走 MinIO multipart。

2. **tree 读路径产品化**
   - 不再把 path LIKE 当子树查询主方案。
   - closure table 负责稳定 p99。
   - Redis 缓存 children/tree snapshot。

3. **写路径以 revision 为事实**
   - `current_revision_id` CAS 是防脏写核心。
   - object pending/committed 状态保证不会暴露半成品。

4. **协作分层**
   - Markdown 用 Y.js。
   - 大文件只做版本广播。
   - presence 不进 DB，走 Redis TTL。

5. **迁移不赌一把**
   - dual write + shadow read + project 灰度。
   - 老 inline 保留回滚窗口。

---

## 四、风险与回滚

| 风险 | 影响 | 缓解 |
|---|---|---|
| closure table 写放大 | 大目录 move 慢 | 子树锁、批处理、限制单次 move 规模、后台 rebuild |
| MinIO 与 DB 双写不一致 | orphan object 或 revision 指针坏 | pending/committed 状态、outbox、GC、hash 校验 |
| Redis 缓存旧读 | 用户看到旧 tree/content | revision key、版本化 key、写后按 revision 读 |
| Y.js update log 膨胀 | 协作文档加载变慢 | 定期 snapshot compact、update TTL/归档 |
| backfill 压垮 DB | 线上延迟升高 | 限速、分 project、低峰执行、可暂停续跑 |
| 读写分离复制延迟 | 新写内容短暂读不到 | 写后读 primary，普通读 replica |
| 目标 G4 表述过强 | 无法严格承诺任一依赖宕机仍读写 | 明确降级矩阵，定义可用边界 |
| 大文件 presigned URL 泄露 | 短时间越权下载 | 短 TTL、绑定 content/revision、审计下载 |

回滚策略：

- schema expand 可保留，不必回滚。
- hybrid read 通过 project feature flag 回旧路径。
- object 写入失败时降级为拒绝大文件写，小 inline 继续。
- Y.js 协作可关闭，只保留 revision 乐观锁。
- Redis 故障直接降级 DB 读，限流保护。
- backfill 可暂停，按迁移游标续跑。
- cutover 后至少保留旧 inline 30 天，保证快速回退。

---

## 五、与现状的差异点清单

| 现状 | 新方案 |
|---|---|
| 4 张表，AutoMigrate | 增加内容表、closure 表、lock 表、outbox 表，建议转向显式 SQL migration |
| inline 1 MB / upload 5 MB | inline 64 KB，大文件 MinIO，支持 multipart ≥1 GB |
| 内容压在 TEXT | 内容指针化，DB 只存小文本 |
| parent_id + path + LIKE | parent_id + closure table + path_key 兼容 |
| 无 Redis | Redis 做 tree/content metadata cache、presence、短锁辅助 |
| base_revision_id 乐观锁 | 乐观锁 + CAS + 子树 fencing lock |
| 无 CRDT/OT/SSE/WS | Markdown 用 Y.js + WebSocket，普通变更可 SSE |
| 无对象存储 | MinIO S3-compatible，自托管 |
| 单实例不可用 | Postgres replica/failover、MinIO distributed、Redis Sentinel/Cluster、后端多实例 |
| 无观测 | API/DB/object/collab 指标、结构化日志、慢查询与告警 |
| LIKE 子树全表扫 | closure index 子树查询，目标 p99 <100ms |
| 无迁移路径 | dual write + backfill + shadow read + project 灰度 |
| 凭证可能靠配置散落 | env/secret 注入，代码不落凭证 |

结论：这套方案偏“存储内核重构”，不是小补丁。它的独特立场是把 Space 从“数据库里塞文件的 CRUD”升级为“元数据事务系统 + 对象内容系统 + 实时协作系统”的组合架构，同时保留 PostgreSQL/Gin/GORM 主体，不引入云厂商 SaaS。
