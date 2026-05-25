# 03 - 方案设计（Space 后端存储工业级重设计）

- Task ID：202605240859-space-backend-storage-industrial-redesign
- 日期：2026-05-24
- 三方输入：`_claude-design.md` / `_codex55-design-raw.md` / `_agy-design-raw.md`
- 最终决断：**待用户在候选中选择**（见第八节）

## 一、三方对齐 / 分歧速览

### 完全共识（三家都推）

1. PostgreSQL 主元数据 + **MinIO（S3 兼容）自托管对象存储**
2. **Hybrid 内容路由**：小内容 inline，大内容 object
3. **Y.js Markdown CRDT**（其他 file_kind 不做 CRDT，仅广播）
4. **Redis 缓存**（cache-aside）
5. PG 主从 + Sentinel/Patroni 故障切换
6. **dual-write + 按 project 灰度** 迁移，可一键回滚
7. 8 类 Prometheus 指标 + 结构化日志 + 慢查询阈值
8. 凭证只走 env/secret，不落代码

### 关键分歧

| 维度 | claude | codex55 | agy | **合并决策** |
|---|---|---|---|---|
| 树结构 | ltree | closure table | **ltree + 物理 ID 物化路径**（rename O(1)） | ✅ **agy 方案**（ltree + 物理 ID） |
| inline 阈值 | 16 KB | 64 KB | 16 KB | ✅ **16 KB**（2:1 多数；保护 DB 热表） |
| 大文件上限 | 100 MB / 1 GB | 100 MB / 1 GB | 2 GB | ✅ **2 GB**（multipart 直传） |
| 协作组件 | hocuspocus 独立进程 | 嵌入 Go | 嵌入 Go（自研） | ✅ **嵌入 Go**（少一个服务） |
| 锁机制 | advisory lock | 显式 locks 表 | **悲观 FOR UPDATE + 环路检测** | ✅ **agy 方案**（最少依赖） |
| 内容去重 | sha256 + ref_count | content_hash | **CAS（sha256→UUID 主键）+ 秒传** | ✅ **agy CAS**（语义最干净） |
| 缓存防御 | 简单 cache-aside | 版本化 key + outbox | **singleflight 防击穿** | ✅ **singleflight**（agy）+ **AfterCommit 失效**（agy） |
| 高频写优化 | per-item leaky bucket | 未强调 | **3 秒防抖落库** | ✅ **3s + 64KB 双触发防抖**（agy） |
| 内容上传协议 | presigned URL | multipart + 后端代签 | **预签名分片直传** | ✅ **预签名直传**（agy）；秒传依赖 CAS |
| 迁移路径 | 4 阶段 | 6 阶段（含 shadow read） | 4 阶段（含一键回滚） | ✅ **6 阶段**（codex shadow read）+ **Redis 灰度白名单一键回滚**（agy） |
| outbox 模式 | 无 | **显式 outbox 驱动 cache 失效 / GC** | 无 | ⚠️ **阶段 2 可选**（起步 GORM AfterCommit hook 已够） |
| 大文件状态 | 无 | **pending → committed 两阶段** | 无 | ✅ **采纳**（防 orphan object） |
| object key 布局 | `space/{project hash}/{sha256[:2]}/{sha256}` | `space/project/{id}/item/{id}/rev/{id}/...` | `space-blobs/{sha256[:2]}/{sha256[2:4]}/{sha256}` | ✅ **CAS 路径**（agy）；project_id 不进 key（因为 CAS 跨 project dedup） |

## 二、合并后的统一方案骨架（推荐基线）

```
┌─────────────────────────────────────────────────────────────────┐
│  前端（Next.js）：编辑器 + 预签名直传 + Y.js client + SSE/WS 订阅 │
└─────────────────────────────────────────────────────────────────┘
              │ REST                       │ WS sync
              ▼                            ▼
┌──────────────────────────┐   ┌──────────────────────────────────┐
│  Gin REST API（无状态）  │   │  Go-Yjs WS Gateway（嵌入同进程）│
│  - tree/content CRUD     │   │  - Awareness 内存广播            │
│  - presigned URL 签发    │   │  - 3s/64KB 防抖落库              │
│  - 乐观锁 + 悲观子树锁   │   │  - 多实例靠 Redis pubsub 互通    │
└──────────────────────────┘   └──────────────────────────────────┘
       │            │                       │
       │ R+W        │ R (singleflight)      │ pub/sub + presence
       ▼            ▼                       ▼
┌──────────────┐  ┌─────────────────────────────┐
│ PgBouncer    │  │  Redis Sentinel (1主2从3哨) │
│  ↓           │  │  - tree snapshot cache       │
│ PG Patroni   │  │  - revision content cache    │
│ 主+从+从     │  │  - presigned URL cache       │
│ (streaming   │  │  - presence (TTL)            │
│  replication)│  │  - 灰度白名单                │
└──────────────┘  └─────────────────────────────┘
       │
       │ object meta（指针）
       ▼
┌─────────────────────────────────────────────────────────────────┐
│  MinIO Cluster 4 节点（Distributed + Erasure Coding 4+2）       │
│  路径：space-blobs/{sha256[:2]}/{sha256[2:4]}/{sha256}          │
└─────────────────────────────────────────────────────────────────┘
```

## 三、统一方案：八维详细决策

### 1. 数据模型

**保留**：`project_space_items` / `project_space_revisions` / `project_space_profile_groups` / `project_space_profile_jobs`

**新增**：

```sql
-- 内容寻址表（CAS）
CREATE TABLE project_space_blobs (
    id              UUID PRIMARY KEY,          -- = sha256 转 UUID（无 project 隔离，全局去重）
    sha256          BYTEA NOT NULL UNIQUE,
    size_bytes      BIGINT NOT NULL,
    mime_type       VARCHAR(128),
    storage_class   VARCHAR(16) NOT NULL,      -- 'inline' | 'minio'
    inline_data     BYTEA,                     -- 仅 size <= 16 KB 时用
    object_key      VARCHAR(256),              -- MinIO 中的 key
    object_state    VARCHAR(16) NOT NULL,      -- 'pending' | 'committed' | 'orphaned'
    ref_count       INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMP NOT NULL,
    committed_at    TIMESTAMP
);
CREATE INDEX idx_blobs_state_ref ON project_space_blobs(storage_class, object_state, ref_count);

-- Y.js 文档快照（仅 markdown）
CREATE TABLE project_space_collab_docs (
    item_id              UUID PRIMARY KEY,
    project_id           UUID NOT NULL,
    ydoc_snapshot        BYTEA NOT NULL,
    snapshot_revision_id UUID NOT NULL,        -- 该 snapshot 对应的 revision
    updated_count        BIGINT NOT NULL DEFAULT 0,
    updated_at           TIMESTAMP NOT NULL
);
CREATE INDEX idx_collab_project ON project_space_collab_docs(project_id);
```

**改动现有表**：

```sql
-- project_space_items
ALTER TABLE project_space_items
    ADD COLUMN path_ltree LTREE,            -- 物理 ID 物化路径，如 '1.15.34'
    ADD COLUMN subtree_version BIGINT DEFAULT 0,  -- 子树变更版本号
    ADD COLUMN size_bytes BIGINT;           -- 冗余 latest revision size

CREATE EXTENSION IF NOT EXISTS ltree;
CREATE INDEX idx_items_project_ltree ON project_space_items USING GIST (project_id, path_ltree);

-- partial unique index（补 codex 阻塞 #2）
DROP INDEX idx_project_space_items_project_path;
CREATE UNIQUE INDEX idx_items_project_path_alive
    ON project_space_items (project_id, path) WHERE deleted_at IS NULL;

-- project_space_revisions
ALTER TABLE project_space_revisions
    DROP COLUMN content_text,             -- 大 TEXT 迁出
    ADD COLUMN blob_id UUID REFERENCES project_space_blobs(id),
    ADD COLUMN parent_revision_id UUID;   -- Git-like 分叉检测
```

> **重要**：项目当前 schema 由 GORM AutoMigrate 驱动，partial index / GIST / ltree 这些 AutoMigrate 无法表达。**必须引入手写 SQL migration**（建议补一个 `scripts/migrations/015_space_industrial_v1.up.sql`，AutoMigrate 跑完后手动 apply）。

### 2. 内容存储

| size | 路径 |
|---|---|
| ≤ 16 KB | `project_space_blobs.inline_data` (bytea) |
| 16 KB ~ 100 MB | 后端流式上传 MinIO，边算 sha256 边传 |
| > 100 MB（含 ≥ 1 GB） | 预签名分片上传（前端直传 MinIO，绕过后端） |

**CAS 秒传**：客户端先算 sha256，调 `POST /space/upload/init` 查 blobs 表，命中直接返 `blob_id`，免上传。

**object key**：`space-blobs/{sha256[:2]}/{sha256[2:4]}/{sha256}`（跨 project 全局去重）

**两阶段提交**（防 orphan）：
1. blob 创建时 `object_state='pending'`
2. 上传完成 + DB 写 revision 成功 → trigger 设 `committed`
3. 后台 GC worker 扫 `pending` 超过 30 min 的 → 删 MinIO 对象 + 删 blob 行
4. `ref_count == 0 AND committed_at < now() - 7d` → 删 MinIO 对象 + 删 blob 行

### 3. 并发控制

| 场景 | 策略 |
|---|---|
| **单文件保存** | `parent_revision_id` CAS：UPDATE 时 `WHERE current_revision_id = base_revision_id`，不匹配 409 + 返最新 |
| **子树 rename / move / delete** | 事务内 `SELECT ... FOR UPDATE` 锁源 subtree + 目标 parent；Go 内存校验环路（target_path 不能包含 src_path 前缀） |
| **物理 ID ltree 优势** | rename 单节点只改 `display_name`，**子节点 path_ltree 不变**（O(1)）；只有 move 子树时才批量 UPDATE 子节点 ltree（仍走 GIST 索引） |
| **subtree_version** | 子树变更时递增；缓存 key 带版本，自动失效 |
| **协作模式** | Markdown：Y.js 自动合并；其他：last-write-wins + 乐观锁 |

### 4. 实时协作

**Markdown CRDT（必做）**：

- Go 后端嵌入 Yjs 状态机（用 `github.com/yjs/y-go` 或 wrapper）
- 端点：`WS /projects/:id/space/items/:item_id/sync`
- 多人光标 / 在线状态（Awareness）：**纯内存广播，绝不落 DB/Redis**
- 多实例广播：Redis Pub/Sub channel `space:collab:{project_id}:{item_id}`
- 持久化：**3 秒防抖 OR 64 KB 增量阈值** → snapshot ydoc 写入 `space_collab_docs` + 派生 markdown 写 `revisions` 表
- 单文档并发上限：`max_peers = 100`；空闲 10 min 自动断 WS

**其他 file_kind**：仅 SSE 广播 item 增删改 + presence。

### 5. 缓存层

| 缓存对象 | Key | TTL | 失效策略 |
|---|---|---|---|
| 项目树快照 | `space:tree:{project_id}:v{subtree_version}` | 5 min | 版本变即失效（写后 subtree_version++） |
| 子目录列表 | `space:children:{project_id}:{parent_id}:v{item_version}` | 5 min | 版本失效 |
| Revision 内容（inline） | `space:rev:{revision_id}` | 永不过期（LRU 驱逐） | 不可变，永不主动失效 |
| Presigned URL | `space:url:{blob_id}:{op}` | 5 min（短于 URL TTL） | 自然过期 |
| Presence 在线集 | `space:presence:{project_id}:{item_id}` | 30 s heartbeat | EXPIRE |
| 灰度白名单 | `space:canary:projects` | 永不过期 | 手动 SADD/SREM |

**关键模式**：
- **singleflight 合并回源**（`golang.org/x/sync/singleflight`）：缓存击穿时同一 key 只回源一次
- **AfterCommit 钩子失效**：GORM `tx.AfterCommit()` 中清 cache，**绝不在事务内清**
- **TTL jitter**：所有 TTL 加 ±10% 随机抖动防雪崩

### 6. 高可用与降级

| 组件 | 高可用 | 单点故障表现 |
|---|---|---|
| PG | Patroni + 1 主 2 从 + PgBouncer，秒级 failover | 主宕：分钟级写不可用；从可读 |
| MinIO | Distributed 4 节点 Erasure 4+2 | 2 节点宕：读写正常 |
| Redis | Sentinel 1 主 2 从 3 哨 | 主宕：秒级切换；全宕：限流到 300 QPS 直连 DB |
| Gin | 无状态多实例 + Nginx 轮询 | 滚动升级零中断 |
| Yjs WS | sticky session（item_id hash 路由）；网关挂时前端自动重连，从 DB snapshot 重建 | 协作短暂中断 |

**降级矩阵**：

| 故障 | 读路径 | 写路径 |
|---|---|---|
| Redis 全宕 | 直连 DB + 限流 300 QPS | 直连 DB |
| MinIO 全宕 | 小 inline 文件继续 | 大文件 503 + retry hint；小文件继续 |
| PG 主宕 | Redis 缓存继续；穿透部分走从库 | 分钟级 503 |
| PG 全宕 | Redis 缓存（永不过期 revision）+ 限流 | 拒绝写 + 排队 |

### 7. 迁移路径（6 阶段，按 project 灰度）

| 阶段 | 内容 | 风险 | 回滚 |
|---|---|---|---|
| **0. Schema Expand** | 加新表 + 新列（兼容旧）；引入手写 SQL migration | 低 | 直接 DROP |
| **1. Dual Write** | 写路径同时写旧 TEXT + 新 blob；feature flag `STORAGE_DUAL_WRITE=on` | 中（存储翻倍） | 关 flag |
| **2. Backfill** | Worker 按 200 行 batch 扫旧 revisions，搬大内容到 MinIO；用 `FOR UPDATE SKIP LOCKED` 避冲突 | 中（DB 压力） | 暂停 worker，按游标续跑 |
| **3. Shadow Read** | 读路径仍走旧；后台并行读新路径，比对 size/hash/revision，差异写审计日志 | 低 | 不影响用户 |
| **4. Project Cutover（灰度）** | Redis `space:canary:projects` SADD project_id；该 project 走新读路径 | 中 | SREM 即回退 |
| **5. Cleanup** | 灰度 100% 后停双写，保留旧 TEXT 30 天后 VACUUM FULL | 低 | 30 天内可回退；之后 inline 摘要 fallback |

### 8. 可观测

**Prometheus 指标**（≥ 12 项）：

```
space_api_duration_seconds{route,method,status}        # p99 / p95
space_revision_size_bytes{file_kind}
space_blob_storage_bytes{storage_class,project_bucket}
space_redis_cache_hit_total{cache_type,status}         # tree/content/url
space_optimistic_conflict_total{route}
space_collab_active_docs                              # 当前 Yjs doc 数
space_collab_active_users{project_bucket}             # presence
space_collab_debounce_flush_total
space_object_put_duration_ms
space_object_get_duration_ms
space_object_multipart_active_total
space_object_orphan_total
space_outbox_lag_seconds                              # 若引入 outbox
space_dual_write_drift_total                          # 迁移期对账
space_singleflight_wait_total
space_db_slow_queries_total{query_name}
```

**慢查询阈值**：
- API p99 > 80 ms 持续 2 min → 告警
- PG 单查询 > 100 ms → GORM warn log
- MinIO PUT > 1 s → error log

**日志字段（zap JSON）**：`trace_id` `project_id` `item_id` `revision_id` `base_revision_id` `route` `latency_ms` `cache_hit` `storage_class` `blob_id` `subtree_version`

## 四、风险与回滚（统一）

| # | 风险 | 缓解 | 回滚 |
|---|---|---|---|
| R1 | inline → MinIO 期间内容丢失 | dual-write + shadow read + 30 天旧字段保留 | 关 dual-write |
| R2 | ltree 迁移 GORM 不兼容 | GORM 层维持 string 字段 `path`，新增 `path_ltree` 由触发器同步 | DROP 新列 |
| R3 | Yjs OOM | 单文档 max_peers=100 + 10 min 空闲断开 + DB snapshot 重建 | 切断 `/sync` 路由，退化为轮询 |
| R4 | MinIO 全宕 | 16 KB 以内 inline 继续 + presigned URL 永久缓存 | 等运维恢复 |
| R5 | Redis 雪崩 | TTL jitter + singleflight + 限流 300 QPS | 直连 DB 降级 |
| R6 | 大目录 move 写放大 | 物理 ID ltree 让 rename 免改子节点；仅 move 时批量更新 | 单次 move 限 1000 节点 |
| R7 | 灰度数据分裂 | dual-write 期保证双边一致；shadow read 对账 | SREM project_id 即一键回退 |
| R8 | CAS sha256 碰撞（理论） | 256-bit 概率 ~ 10^-77；不缓解 | 不需要 |

## 五、与现状的差异清单

| 维度 | 现状 | 改后 |
|---|---|---|
| DB 表数 | 4 | 6（+ blobs + collab_docs） |
| inline 阈值 | 1 MB | **16 KB** |
| upload 阈值 | 5 MB hard cap | **2 GB**（multipart 直传） |
| 树查询 | LIKE 全表扫 | ltree `<@` + GIST 索引 |
| rename 写放大 | 全子树改 path | **物理 ID ltree → O(1) 单节点** |
| 唯一索引 | `(project_id, path)` 全量 | partial `WHERE deleted_at IS NULL` |
| 对象存储 | 无 | MinIO Distributed Erasure |
| 缓存 | 无 | Redis Sentinel + singleflight + AfterCommit |
| 副本 | 无 | PG Patroni + 主从 |
| 协作 | last-write-wins | Markdown Y.js CRDT + 3s 防抖 + Awareness |
| 内容去重 | 无 | sha256 CAS + 秒传 + ref_count GC |
| 大文件 | 5 MB cap | presigned 直传 + 多端 1 GB+ |
| 可观测 | 基础日志 | 16 类指标 + zap 结构化 + 分布式 trace |
| docker-compose | postgres+app+web+neo4j | + minio×4 + redis×3 + pgbouncer + patroni |

## 六、与上一轮 task 202605221327 的边界

| 上一轮（业务层） | 本轮（基础设施层） |
|---|---|
| 7 类编辑器 UI | 不动 |
| profile-card 一等公民 | 不动 |
| API contract `/space/*` | 仅**扩展**（新增 presigned URL / WS sync），不破坏 |
| 5 条 codex 阻塞项中第 #2（partial unique index）| **本轮顺便落地** |
| 5 条中其他 4 项 | 已修，不重做 |

## 七、实施 task 拆分建议（本轮后续）

| 子 task | 范围 | 工期估 |
|---|---|---|
| T1：手写 SQL migration（partial index + ltree + blobs/collab_docs） | DDL | 0.5 d |
| T2：MinIO 部署 + Go client wrapper + CAS 路径 | 基础设施 | 1 d |
| T3：内容存储路由（≤16KB inline / >16KB MinIO）+ 两阶段提交 + GC worker | 后端 | 2 d |
| T4：Redis 接入 + tree/content cache + singleflight + AfterCommit 失效 | 后端 | 1.5 d |
| T5：predigned URL 端点 + 前端直传适配 | 全栈 | 1 d |
| T6：物理 ID ltree 迁移 + GORM 表达式索引适配 | DB + 后端 | 1.5 d |
| T7：悲观子树锁 + 环路检测 | 后端 | 0.5 d |
| T8：Yjs WS gateway + Awareness + 3s 防抖落库 | 后端 | 3 d |
| T9：dual-write + Backfill worker + Shadow read 对账 | 后端 + worker | 2 d |
| T10：Patroni + PgBouncer + Sentinel + Distributed MinIO docker-compose | 部署 | 1 d |
| T11：16 类 Prometheus 指标 + zap + 慢查询告警 | observability | 1 d |
| T12：压测 + 调优（500 QPS PUT / 5k QPS GET / 100w items） | QA | 2 d |

**合计**：约 17 人 · 天。**强烈建议分两个里程碑**：

- **里程碑 1**（最小工业级）：T1+T2+T3+T4+T5+T6+T7+T10+T11+T12 ≈ 12 d → 解决 G1/G2/G3/G4/G5/G6
- **里程碑 2**（协作能力）：T8 + 配套 ≈ 4 d → 解决 G7

## 八、候选呈用户决断

由于实施工期与运维复杂度有显著差异，列出两个候选供用户选：

### 候选 A —— 满血工业级（17 人·天 / 里程碑 1+2）

完整执行第二节骨架，**全部 8 维改造 + 协作**。docker-compose 服务从 4 个增到 12 个（postgres×3 + minio×4 + redis×3 + pgbouncer + patroni + nginx）。一次到位，覆盖 G1-G7 全部目标。

### 候选 B —— 最小工业级（12 人·天 / 仅里程碑 1）

只做存储基础设施，**不做 CRDT 协作**。docker-compose 增到 9 个（去掉 Yjs 网关相关）。覆盖 G1-G6；G7 退化为「广播 + 乐观锁」。可后续追加协作。

### 候选 C —— 渐进试点（5 人·天）

只做 T1+T3+T4+T5+T11，**MinIO 单实例 / Redis 单实例 / 不引入 Patroni**。验证读写主路径可行性，不上 HA。docker-compose 增 2 个服务（minio + redis）。覆盖 G1（部分） + G2/G3 部分。

**取舍对照**：

| 项 | A 满血 | B 最小工业 | C 渐进试点 |
|---|---|---|---|
| 大文件 | ✅ ≤2 GB | ✅ ≤2 GB | ✅ ≤100 MB |
| 高读 QPS | ✅ ≥5k | ✅ ≥5k | ⚠️ ≥1k |
| 高写 QPS | ✅ ≥500 | ✅ ≥500 | ⚠️ ≥100 |
| HA | ✅ G4 全 | ✅ G4 全 | ❌ 单点 |
| 树性能 100w items | ✅ | ✅ | ✅ |
| 多人协作 | ✅ Y.js | ❌ | ❌ |
| docker-compose 服务数 | 12 | 9 | 6 |
| 工期 | 17 d | 12 d | 5 d |
| 运维难度 | 高 | 中 | 低 |

## 九、验证方案（实施 task 用）

每个 T 子 task 完成后必须有：
- 单元测试（service 层 mock）
- 集成测试（用 testcontainers 起真 PG / Redis / MinIO）
- 压测（k6 / vegeta 跑 G2/G3 指标）
- **症状级验证**：前端浏览器实测大文件上传 / 多人协作 / 树查询
