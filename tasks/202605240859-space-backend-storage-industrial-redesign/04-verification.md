# 04 - 验证（设计阶段：方案完整性 + 三方一致性）

- Task ID：202605240859-space-backend-storage-industrial-redesign
- 日期：2026-05-24
- 性质：本任务是**设计阶段**交付（不含代码），所以「验证」聚焦于「设计是否完整、三方是否对齐、用户是否已决断」，不含部署/编译/单测/压测；那些都是实施 task 的事。

## 一、设计完整性自检（八维 × 三个动作）

| 维度 | claude 出 | codex55 出 | agy 出 | 03-design.md 已收敛 | AC 落地 |
|---|---|---|---|---|---|
| 1. 数据模型 | ✅ | ✅ | ✅ | ✅ ltree 物理 ID + blobs + collab_docs | AC3 |
| 2. 内容存储 | ✅ 16 KB / 100 MB | ✅ 64 KB / 1 GB | ✅ 16 KB / 2 GB | ✅ 16 KB + 2 GB + CAS + 两阶段提交 | AC3 |
| 3. 并发控制 | ✅ advisory | ✅ locks 表 | ✅ FOR UPDATE + 环路 | ✅ 悲观子树 + CAS 乐观锁 | AC3 |
| 4. 实时协作 | ✅ Yjs + 独立进程 | ✅ Yjs + 嵌入 | ✅ Yjs + 嵌入 + 防抖 | ✅ 嵌入 Go + 3s/64KB 防抖 + Awareness 不落库 | AC3 |
| 5. 缓存层 | ✅ cache-aside | ✅ 版本化 key | ✅ singleflight | ✅ 版本化 key + singleflight + AfterCommit | AC3 |
| 6. 高可用 | ✅ replica | ✅ Patroni | ✅ Patroni + 降级矩阵 | ✅ Patroni + Erasure + Sentinel + 降级矩阵 | AC3 |
| 7. 迁移路径 | ✅ 4 阶段 | ✅ 6 阶段 + shadow read | ✅ 4 阶段 + Redis 白名单 | ✅ 6 阶段（含 shadow + 一键回滚） | AC3 |
| 8. 可观测 | ✅ 8 类 | ✅ 4 类聚合 | ✅ Prometheus + zap + trace_id | ✅ 16 类指标 + zap + 慢查询告警 | AC3 |

## 二、三方一致性证据

### 完全共识（三家均提）

```
PG 主元数据  ✅✅✅
MinIO 自托管  ✅✅✅
Y.js Markdown CRDT  ✅✅✅
Redis 缓存  ✅✅✅
PG 主从 + 自动 failover  ✅✅✅
dual-write + 按 project 灰度  ✅✅✅
8+ Prometheus 指标  ✅✅✅
凭证只走 env  ✅✅✅
```

### 关键分歧及收敛理由

| 分歧 | 决策 | 收敛理由 |
|---|---|---|
| 树（ltree vs closure） | **ltree + 物理 ID** | 2:1 多数；agy 提的「物理 ID 让 rename O(1)」是关键洞察 |
| inline 阈值（16/64 KB） | **16 KB** | 2:1 多数；保护 DB 热表 + TOAST |
| 上传上限（100 MB/1 GB/2 GB） | **2 GB** | 取最大值；预签名直传后端零内存压力 |
| 锁机制（advisory/locks 表/FOR UPDATE） | **FOR UPDATE + 环路检测** | 最少依赖；codex 的 locks 表是 over-engineering 起步 |
| 协作组件（独立进程 vs 嵌入 Go） | **嵌入 Go** | 2:1；少一个服务、运维更简单；后续可拆 |
| 缓存防御（无 vs 版本化 vs singleflight） | **三个全用** | 都不冲突；singleflight 是 agy 的关键亮点 |
| 迁移阶段数（4 vs 6 vs 4） | **6 阶段** | codex 的 shadow read 是迁移期对账关键 |
| 内容去重（无 vs hash vs CAS） | **agy CAS** | 语义最干净；秒传是免费红利 |

## 三、用户决断结果

| 决断项 | 结果 |
|---|---|
| 候选方案 | **A 满血工业级**（17 d，覆盖 G1-G7） |
| 下一步 | **停在设计交付**，落 04/05/commands 即收口 |
| 实施时机 | 由用户后续另开 task 触发 |

## 四、本任务（设计阶段）验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | 现状盘点覆盖 4 表 + 10 API + inline 阈值 + object 未实现 + 邻接表 + 无 CRDT + 5 条 codex 阻塞项 | ✅ 02-current-state.md 第一/八节 |
| AC2 | claude / codex55 / agy 三方各自独立出设计，互不参考 | ✅ 三方文件各 173 / 638 / 409 行；codex/agy 后台跑，claude 不偷看 |
| AC3 | 03-design.md 覆盖 8 维 | ✅ 第三节明确决策 |
| AC4 | ≥2 候选 + 理由 + 取舍 | ✅ 第八节 A/B/C 三候选 + 取舍对照表 |
| AC5 | 用户决断结果 | ✅ A 满血 + 停在设计交付 |
| AC6 | 后续实施 task 拆分建议 | ✅ 第七节 T1-T12 + 两个里程碑 |

**全部 AC 通过**。

## 五、本任务不做（明确）

- ❌ 任何代码改动（设计阶段交付）
- ❌ docker-compose 修改
- ❌ DB 迁移执行
- ❌ 压测（实施 task T12 才做）
- ❌ 浏览器症状级验证（实施 task 才做）

## 六、下一步路线图（移交后续 task）

| # | 子 task 建议 ID | 范围 | 优先级 |
|---|---|---|---|
| 1 | `<date>-space-storage-T1-migration` | DDL：partial unique index + ltree + blobs/collab_docs | P0 |
| 2 | `<date>-space-storage-T2-minio` | MinIO 部署 + Go client wrapper | P0 |
| 3 | `<date>-space-storage-T3-content-router` | inline/MinIO 路由 + 两阶段 + GC | P0 |
| 4 | `<date>-space-storage-T4-redis-cache` | Redis + tree/content + singleflight + AfterCommit | P0 |
| 5 | `<date>-space-storage-T5-presigned-upload` | 预签名 URL 端点 + 前端直传 | P0 |
| 6 | `<date>-space-storage-T6-physical-id-ltree` | 物理 ID ltree 迁移 | P0 |
| 7 | `<date>-space-storage-T7-subtree-lock` | 悲观子树锁 + 环路检测 | P0 |
| 8 | `<date>-space-storage-T8-yjs-collab` | Yjs WS gateway + 防抖 + Awareness | **P1（里程碑 2）** |
| 9 | `<date>-space-storage-T9-dual-write-migration` | dual-write + Backfill + Shadow read | P0 |
| 10 | `<date>-space-storage-T10-ha-deployment` | Patroni + PgBouncer + Sentinel + Distributed MinIO | P0 |
| 11 | `<date>-space-storage-T11-observability` | 16 类指标 + zap + 告警 | P0 |
| 12 | `<date>-space-storage-T12-bench` | k6 压测 5k GET / 500 PUT / 100w items | P0 |

**关键依赖**：T1 → T3/T4；T2 → T3/T5；T9 在 T1-T7 完成后启动；T10/T11 与 T1-T9 并行；T12 最后做。
