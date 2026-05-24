# 05 - 交付总结与闭环（Space 后端存储工业级重设计 · 设计阶段）

- Task ID：202605240859-space-backend-storage-industrial-redesign
- 日期：2026-05-24
- 任务级别：**P 级**（DB schema + 公共接口 + 部署脚本 + 数据迁移）
- 结论：**设计阶段交付完整闭环**；用户选定方案 A 满血工业级；实施另开 task

## 一、变更说明

### 改了什么

**0 行代码改动**。本任务是「设计阶段」P 级任务，仅交付方案文档：

| 文件 | 内容 |
|---|---|
| `01-requirements.md` | 需求分析（G1-G9 目标、量化指标、约束、风险） |
| `02-current-state.md` | 现状盘点（4 表 schema、10 API、阈值、痛点 10 条） |
| `03-design.md` | 三方合并后的统一方案 + 八维决策 + 3 候选 |
| `04-verification.md` | 三方一致性证据 + 用户决断 + AC 自检 |
| `05-delivery.md` | 本文件 |
| `commands.md` | 命令记录 |
| `_design-brief.md` | 给 codex/agy 的统一 brief |
| `_claude-design.md` | claude 独立产物（173 行） |
| `_codex55-design-raw.md` | codex gpt-5.5 独立产物（638 行） |
| `_codex55-design-stderr.log` | codex stderr |
| `_agy-design-raw.md` | agy 独立产物（409 行） |
| `_agy-design-stderr.log` | agy stderr |

### 为什么这么改

用户原话：

> 重新设计 space 的后端存储 ... 你和 codex 和 agy 一起商量出来一个最合适的，工业级的方案，要高性能，高可用，高并发都能扛。

上一轮 `202605221327-space-module-redesign` 把业务层 + UI 做完了，但**存储基础设施**仍是 demo 级：1 MB inline cap、5 MB upload cap、邻接表 + LIKE、无对象存储、无缓存、无副本、无协作。本轮聚焦"基础设施层"，与上一轮正交。

### 三方协作过程

| 方 | 角色 | 改代码 | 推荐 | 关键贡献 |
|---|---|---|---|---|
| claude | 主笔 + 合并 | ❌（设计阶段） | 阶段化推进 | ltree 路线、CAS dedup 思想 |
| codex gpt-5.5 | 独立设计 | ❌ | closure table + outbox | shadow read 对账、两阶段提交 pending/committed |
| agy | 独立设计 + 评审 | ❌ | ltree 物理 ID + CAS | rename O(1)、3s 防抖落库、singleflight 防击穿、降级矩阵 |

三方完全共识 8 条，关键分歧 8 项均收敛（见 04-verification.md 第二节）。

### 用户决断

| 决断项 | 结果 |
|---|---|
| 候选方案 | **A 满血工业级**（17 人·天，覆盖 G1-G7） |
| 下一步 | **停在设计交付**，实施另开 task |

### 改动文件总计

设计文档 12 个；0 代码；0 配置；0 schema。

### 配置 / 接口 / 数据变更

**全部为「方案中规划」，本任务不触发**：

- 接口扩展：新增 `POST /space/upload/init`、`POST /space/upload/complete`、`WS /space/items/:id/sync`
- DB schema：新增 2 表（blobs / collab_docs）+ 现有 2 表加列 + partial unique index
- 部署：docker-compose 增至 12 服务（+ MinIO×4 + Redis Sentinel×3 + PgBouncer + Patroni 切换）
- 数据迁移：dual-write + backfill + shadow read 6 阶段

### 回滚预案

本任务零代码改动，**无需回滚**。后续实施 task 各自负责回滚。

### 已知限制

- 03-design.md 第七节 T1-T12 是估算工期；实际可能因 PG ltree / Yjs Go 库的集成成熟度浮动 ±30%
- 协作（T8）依赖 Yjs Go 实现的稳定性；若选型不顺可降级为「广播 + 乐观锁」（候选 B 路径）
- HA（T10）docker-compose 起 12 服务对开发机内存有要求（建议 ≥ 16 GB）

## 二、闭环验收

| AC | 项 | 结果 |
|---|---|---|
| AC1 | 现状盘点完整 | ✅ 02-current-state.md 覆盖 4 表 + 10 API + 10 痛点 |
| AC2 | 三方独立设计 | ✅ claude / codex55 / agy 三份独立产物，共 1220 行 |
| AC3 | 八维设计明确决策 | ✅ 03-design.md 第三节，每维有「明确选择 + 理由 + 取舍」 |
| AC4 | ≥2 候选 + 取舍 | ✅ 03-design.md 第八节 A/B/C 三候选 + 对照表 |
| AC5 | 用户决断 | ✅ AskUserQuestion 收：A 满血 + 停在设计交付 |
| AC6 | 后续实施拆分建议 | ✅ 03-design.md 第七节 T1-T12 + 04-verification.md 第六节路线图 |

**全部 AC 通过**。

### 验证证据

- 文件存在：`ls tasks/202605240859-space-backend-storage-industrial-redesign/` 列出 12 个文件
- 行数：`wc -l _claude-design.md _codex55-design-raw.md _agy-design-raw.md` → 173 + 638 + 409 = 1220
- 用户决断：本轮对话 AskUserQuestion 工具回执原文已落地到 04 第三节

## 三、上线建议

❌ **本任务不上线**（无代码改动）。

✅ **建议立即开 T1 task 启动里程碑 1**：从 `202606xxxx-space-storage-T1-migration` 起步，按 P0 顺序执行 T1-T7+T9-T12，约 12 d。

✅ **里程碑 1 完成、压测达标后再启动 T8（协作）**，4 d 追加。

✅ **首批灰度对象**：建议先选 1 个内部测试 codeset（如当前 d90cc154 这个）作为灰度白名单第一员。

## 四、后续待办

| 项 | 触发条件 | 谁来开 |
|---|---|---|
| T1-T12 子 task 创建 | 用户授权进入实施阶段 | 用户 / claude |
| T1 实施 | 启动里程碑 1 | 实施 agent（建议 codex 或 claude） |
| T8 实施 | 里程碑 1 完成 + 压测过 | 实施 agent |
| 灰度配置 | T9 完成后 | 运维 + 用户 |
| 全量切 | 灰度 100% 稳定 30 d | 运维 + 用户 |

## 五、与历史 task 关系

| Task ID | 主题 | 与本任务关系 |
|---|---|---|
| 202605221327-space-module-redesign | UI + 业务层 + profile-card | 上一轮，正交；本轮顺便落地它的阻塞 #2（partial unique index） |
| 202605231103-space-module-acceptance-test | 验收测试 | 实施 task 完成后可复用其 test fixtures |
| 202605232129-space-csv-live-edit | CSV 双模式 | 不影响 |
| 202605232223-space-csv-grid-doubleclick-edit-fix | CSV bug fix | 不影响 |

## 六、备注

本任务是「典型的 P 级设计阶段交付」样本：

1. 没有跳过分析、没有跳过设计、没有跳过验证（设计阶段验证 = 三方一致性 + 用户决断）
2. 严格遵守「设计阶段不改代码」边界
3. 充分利用三方协作（claude + codex gpt-5.5 + agy）出独立方案后合并
4. 后续实施明确拆分到 12 个子 task，每个独立闭环

可作为后续大型基础设施重设计任务的参考模板。
