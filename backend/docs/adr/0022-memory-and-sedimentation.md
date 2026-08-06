# ADR 0022：记忆一等化与沉淀机制（M4）

- 状态：accepted（2026-06-12 用户授权免过目直接实施）
- 级别：A+（新增数据表与内部事件机制；不触鉴权/支付）
- 上游：GOAL 原则三/四、基座 2/3，v2 概设 D5/D8，ADR 0017（Routine 安全模型）、0019（资产三件套）、0020（产物流水线）
- 设计基准：工业级三高。

## 一、问题

① 记忆仅有用户级 JSON 文件（`GlobalMemoryStore`，无项目级、无检索、卷挂载单点），分析结论与用户纠偏随会话蒸发——「越用越懂」无从谈起；② 沉淀三分法缺两轴：无脚本资产、无事件触发（Hook），Routine 定时轴孤掌难鸣；③ 产物流水线的结论无处沉淀。

## 二、决策

### 1. 记忆一等化（pkg/memory，自 pkg/agent 拆出重构）

- **PG `memories` 表**：`id`、`scope('user'|'project')`、`owner_id`（NOT NULL）、`project_id`（project scope 必填）、`kind`（preference/insight/correction/conclusion/note）、`title`、`content`、`source('auto'|'confirmed')`、`embedding vector(1024)`（可空）、时间戳。索引：`(owner_id, scope)`、`(project_id)`、向量索引。
- **检索双路**：embedding provider 可用时向量检索（写入时异步补向量），不可用或未补时回退 kind/标题/内容关键词过滤——显式降级不失能（原则一：智能层退化不丢基础功能）。`confirmed` 永远排序优先于 `auto`。
- **写入策略**：Agent memory tool 显式读写（替换现 JSON 工具，工具名与语义保持，surface 无感）；产物流水线四轨成功后将结论摘要自动写入项目记忆（source=auto）；用户在 UI 确认/编辑后升格 confirmed。
- **迁移**：bootstrap 一次性导入既有 `.code-scalpel/memories/global/*.json` → user scope（幂等，按文件名键防重）；导入后 JSON 路径退役（fail-closed：导入计数断言 ≥ 文件数）。

### 2. 事件总线（pkg/events）

- **持久事件日志 + NOTIFY 唤醒**：`platform_events` 表（id、type、payload jsonb、created_at）追加写；`pg_notify('platform_events', type)` 唤醒订阅者；消费走 `event_subscriptions` 游标（订阅者 id + last_event_id，SKIP LOCKED 抢占）——可重放、不丢事件、多实例安全。
- **首批事件**：`analysis.completed`、`artifact.track_finished`、`asset.published`、`routine.run_finished`。现有直连触发（InsightsPrebuilder/ArtifactDispatcher/LayoutPrecomputer 接缝）**不改动**，事件总线为新增并行通道，M4 仅 Hook 消费；旧接缝收敛到总线留待后续评估（避免一次动太多生产路径）。

### 3. 脚本资产与 Hook（沉淀三分法补全）

- **`scripts` 资产表**：套 ADR 0019 三件套（owner_id NOT NULL、visibility 二元、forked_from_id；非版本化，开关式可见性）。**v1 运行时 = 白名单动作配方**（JSON 步骤序列，动作枚举：`rerun_artifact_track` / `refresh_lexicon` / `run_skill` / `write_memory` / `notify`），无任意代码执行——RCE 面为零，任意脚本留待安全 ADR（沿 0017 决议）。
- **`hooks` 表**：`owner_id`、`event_type`、`filter jsonb`（如 project_id 匹配）、`target('script'|'skill')`、`target_id`、`enabled`。事件总线消费者按订阅分发，执行身份=hook owner，副作用档位沿 ADR 0017。
- **Routine 扩充**：预制 handler 增「术语册刷新」「健康巡检摘要」（产出走 artifact/工单形态，晨间待审：复用 AutomationDigest 模式）。

## 三、三高（硬性章节）

**高并发**：事件消费 SKIP LOCKED 游标抢占（多实例不重不漏）；hook 执行入 jobs 队列复用既有底座，单 hook 失败隔离重试；memories 写入轻事务，无热点行。
**高性能**：事件追加写 + 游标批量拉取；记忆向量异步补写（不阻塞主流程）、检索带 scope/owner 复合索引；脚本配方为纯查表分发，无解释器开销。
**高可用**：事件日志持久可重放，NOTIFY 仅是加速器（订阅者轮询兜底）；记忆检索降级路径显式；hook 风暴防护——单事件单 owner 的 hook 数上限 + 执行频率限速；全链 Prometheus 指标（事件滞后量、hook 成败、记忆读写）。

## 四、迁移与回滚

纯新增三表 + JSON 一次性导入（含断言）；回滚 = 停消费者 + 表保留；JSON 原文件迁移后保留盘上备查（不删卷）。

## 五、切片（三趟 codex）

P1 记忆一等化：pkg/memory + 表 + 迁移导入 + agent 工具切换 + 检索双路；P2 事件总线 + scripts/hooks 资产 + 白名单运行时 + hook 分发；P3 流水线结论写记忆接线 + Routine 预制 handler 扩充 + `/tack/memory` 前端适配（confirmed 升格交互）+ hook 管理最小 UI。

## 六、验收（症状级）

记忆跨会话生效实测（写入→新会话检索命中）；JSON 导入计数断言过；一条 hook 端到端（事件→脚本配方→动作执行）；一条夜间例程产出晨间工单；多实例并发消费无重复执行（测试模拟）；检索在无 embedding provider 时降级可用。
