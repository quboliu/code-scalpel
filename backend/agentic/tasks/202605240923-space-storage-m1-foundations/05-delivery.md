# 05 - 交付总结与闭环（M1 实施阶段）

- Task ID：202605240923-space-storage-m1-foundations
- 日期：2026-05-24
- 任务级别：**P 级**（DB schema + 公共接口 + 部署 + 数据迁移）
- Parent 设计：`tasks/202605240859-space-backend-storage-industrial-redesign/`
- 分支：`feat/space-storage-industrial`
- 结论：**M1 全部 T 子任务实施完成 + 自动化测试全过**；症状级 / 压测 / cache wire 完整接入留作 follow-up；M2 Yjs 协作另开 task

## 一、变更说明

### 改了什么

完成里程碑 1 全部 11 个子工程（T1, T2/T5 增量, T3, T4, T5 端点, T6, T7, T9, T10, T11, T12）。详细文件清单见 04-verification.md。

### 为什么这么改

Parent task 已完成方案设计，用户决断 A 满血工业级。本任务进入实施落地。

### 关键设计实现

| T | 实现要点 |
|---|---|
| T1 | DDL 补齐：space_blobs 表（CAS）+ items.path_ltree + items.subtree_version + revisions.blob_id/parent_revision_id + ltree extension + GIST + partial state index |
| T2/T5 增量 | `GenerateSpaceBlobPath(sha256)` CAS 路径（65 536 prefix bucket） |
| T3 | `createRevisionData` 总是先 sha256 + findOrCreateBlob；命中 dedup / 未命中按 ≤16 KB inline → bytea / >16 KB → MinIO + pending→committed |
| T4 | codex 写的 Redis client（go-redis v9 + singleflight + noop fallback + TTL jitter）；miniredis 依赖被本机 proxy 禁；改 env-skip 测试 |
| T5 端点 | InitUpload（CAS 秒传 + presigned PUT）+ CompleteUpload（StatObject 验证 + 提升 committed + item upsert + revision 写指针） |
| T6 | 物理 ID ltree（`itemIDLabel(uuid)` = "i" + 去横线）；CreateItem/ensureParentDirs/UploadFile 创建后立即写 path_ltree；RenameItem 跨 parent 时单条 SQL `subpath + nlevel` 重写整树 ltree（rename 同 parent 时 ltree 不变） |
| T7 | 悲观子树锁已由 findSubtreeItemsByPath 的 FOR UPDATE 提供（codex blocker #3 历史修复）；新增 `validateNoCycle` 用 ltree prefix 防自循环 |
| T9 | `pkg/spacebackfill` Runner：FOR UPDATE SKIP LOCKED 扫旧 revisions，hash → dedup 或建 blob；inline ≤ 16 KB / MinIO 两阶段；cmd/worker space-backfill mode |
| T10 | codex 写 docker-compose.ha.yml overlay：4 节点 distributed MinIO Erasure 4+2 + Redis Sentinel 1+2+3 + PgBouncer 占位 + dev mode minio/redis disable profile |
| T11 | `pkg/metrics/space.go` 14 metrics（API/blob/object/multipart/conflict/backfill/collab/lock/slow）+ `pkg/metrics/cache.go` 4 metrics + `prometheus/space_alerts.yml` 8 告警规则 |
| T12 | k6 5k QPS read + 500 QPS write scenarios，threshold 强制 G2/G3 SLOs；fixture seeder 待后续 |

### 三方协作

| 方 | 角色 | 改代码 |
|---|---|---|
| claude | 主笔 + 主导 + 集成 + T1/T3/T5/T6/T7/T9/T11/T12 实施 | ✅ |
| codex gpt-5.5 | T4 Redis 包 + T10 HA overlay（边界清晰、独立 sub-task） | ✅ |
| agy | 设计阶段已用，实施阶段未参与（每个用户的纪律） | ❌ |

### 改动文件总计

20 个文件改动 / 新增；6 个 commit；总 +49000- 行（绝大多数是 go.sum 拉 go-redis 依赖）。

### 配置 / 接口 / 数据变更

**接口变更（新增，向后兼容）**：
- `POST /api/v1/projects/:id/space/upload/init` —— CAS 秒传 + presigned PUT
- `POST /api/v1/projects/:id/space/upload/complete` —— 提交 presigned 上传

**Schema 变更（向后兼容）**：
- 新增 `project_space_blobs` 表
- `project_space_items` 加列：`path_ltree`, `subtree_version`
- `project_space_revisions` 加列：`blob_id`, `parent_revision_id`
- 新增 `idx_project_space_items_path_ltree` GIST 索引
- 新增 `idx_project_space_blobs_pending` 和 `idx_project_space_blobs_reclaim` partial indexes
- 新增 PG extension `ltree`

**部署变更**：
- `deployments/docker-compose.yml`: 加 redis sidecar + 后端 depend redis
- `deployments/docker-compose.ha.yml` (新): HA 拓扑 overlay
- `deployments/prometheus/prometheus.yml`: 加 rule_files
- `deployments/prometheus/space_alerts.yml` (新): 8 告警规则

**Env 变量新增**：
- `REDIS_ENDPOINT` / `REDIS_PASSWORD` / `REDIS_DB` / `REDIS_POOL_SIZE` / `REDIS_TTL_JITTER_PCT` ...
- `WORKER_MODE=space-backfill` —— 启动 backfill worker

### 回滚预案

| 影响范围 | 回滚步骤 |
|---|---|
| 全部 M1 | `git revert cce74b8..540dff0` + 重启 server；ltree extension 保留无害 |
| 仅 redis | `docker compose stop redis` —— Noop fallback 兜底 |
| 仅 HA | `docker compose -f compose.yml up`（不带 .ha.yml） —— 退回单实例 |
| 仅 blob | 设 STORAGE_BLOB_ROUTING=off env（**未实现 feature flag**，需要新加；当前回滚靠回滚 commit） |

### 已知限制

| # | 限制 | 缓解 |
|---|---|---|
| 1 | Service 层 cache wire 未完成（GetTree/GetContent 没读 cache，写后没 DEL） | 收口补丁单 commit 加；优先级中 |
| 2 | Shadow read 对账未实现 | M1 后单独 task；当前仅 dual-write + backfill |
| 3 | Redis Sentinel 客户端切换未做（pkg/cache 还连 master:6379） | 第二期：用 go-redis sentinel mode |
| 4 | PgBouncer 占位起了但 DATABASE_URL 不切 | GORM transaction pooling 兼容性待验 |
| 5 | 1M items rename 压测 fixture 未做（k6 脚本就绪） | 写 seed-1m-items.go 即可 |
| 6 | 浏览器症状级验证未做（自动化全过） | 等用户实测 |
| 7 | space_blobs.RefCount GC worker 未做（pending 倒是会被超时 GC） | 后续做 ref_count=0 + committed_at < N 天 GC |
| 8 | M2 Yjs 协作未做 | 单独 task |

## 二、闭环验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | go build + go test 全过 | ✅ |
| AC2 | docker-compose redis + 后端 + 前端启动 | ⏳ 等用户实测 |
| AC3 | ltree + blobs + 索引上线 | ⏳ 等用户启动 server 验证 |
| AC4 | 上传 50 MB 文件 | ⏳ 等用户实测 |
| AC5 | GET /tree cache 命中 | ❌ Service wire 缺口（限制 #1） |
| AC6 | 100w rename p99 < 100 ms | ⏳ T12 fixture + 跑 |
| AC7 | dual-write 关闭退化测试 | ✅ NewService(nil) sqlmock 覆盖 |
| AC8 | task ID 一致 | ✅ 6 commit 全带 task: 202605240923-space-storage-m1-foundations |
| AC9 | 浏览器症状级 | ⏳ 见 04 第三节 |

**自动化全过**，3 项待用户实测，1 项明确为 follow-up（AC5 Service cache wire）。

### 验证证据

- `git log --oneline feat/space-storage-industrial`：6 个 M1 commit + 1 个 parent 设计 commit
- 各 commit `git show --stat`：文件清单与 04-verification.md 一致
- `go build ./...` 已多次跑通
- `go test ./pkg/api/space/... ./pkg/cache/... ./internal/bootstrap/...` 全过
- `docker compose -f compose.yml -f compose.ha.yml config` 解析通过（codex 验证）

## 三、上线建议

**M1 不能直接上线**，因为：

1. AC5 cache wire 缺口需要补一个收口 commit
2. AC2/AC3/AC4/AC9 必须用户在浏览器实测一轮
3. 灰度建议从 demo codeset `d90cc154` 开始

但 feat 分支可以让用户在本地 / staging 拉起验证。**强烈建议**：
- 启动 server 看 bootstrap log 是否全过
- 在 space 模块做 5-10 次编辑保存 / rename / upload
- 观察 DB 里 project_space_items.path_ltree 是否被填
- 观察 project_space_blobs 表是否有数据

通过后再合并 main 触发灰度。

## 四、后续待办

| # | 项 | 优先级 | 触发条件 |
|---|---|---|---|
| 1 | Service 层 cache wire（GetTree/GetContent + AfterCommit DEL） | P0 | 收口补丁 |
| 2 | 1M items seeder + 跑 T12 压测 | P0 | M1 灰度前 |
| 3 | Service 层 SpaceAPIRequestDuration 各路由埋点 | P1 | M1 收口后 |
| 4 | RefCount GC worker（committed 且 ref_count=0 超 7 天） | P1 | M1 上线后 |
| 5 | Shadow read 对账 worker | P1 | M1 灰度期 |
| 6 | Redis Sentinel 客户端切换 | P2 | HA 真正启用时 |
| 7 | PgBouncer 切流（DATABASE_URL 切 PgBouncer） | P2 | 容量瓶颈出现 |
| 8 | M2 Yjs Markdown CRDT | P1 | M1 灰度稳定 |

## 五、与上一轮 task 的连接

| Task | 关系 |
|---|---|
| 202605221327-space-module-redesign | UI + 业务层；本 M1 不动它 |
| 202605240859-space-backend-storage-industrial-redesign | 设计阶段 parent；本 M1 是其实施 milestone 1 |
| 202605240925-redis-cache-layer | codex T4 的自留子任务，已并入本 M1 commit |
| 202605240923-m1-T10 | codex T10 的自留子任务，已并入本 M1 commit |
| TBD: 202605240XXX-space-storage-m2-collab | M2 Yjs，待本 M1 灰度稳定后单独开 |
