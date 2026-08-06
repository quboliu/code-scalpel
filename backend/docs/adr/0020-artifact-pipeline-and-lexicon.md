# ADR 0020：四产物流水线与术语册引擎（M2）

- 状态：accepted（2026-06-11 用户授权免过目直接实施）
- 日期：2026-06-11
- 级别：A+（新增数据表与公共接口；不触鉴权/支付）
- 上游：GOAL.md 能力一（图文表册）/ 原则一二五、v2 概设 D2/D3、ADR 0019（统一资产内核）
- 设计基准：工业级三高（高并发 / 高性能 / 高可用），不做玩具管线。
- UI 修订（2026-06-28）：术语册仍保留 Space 文件 + 结构化 API 双形态，但用户入口并入 `/codesets/[id]?tab=space`，不再作为独立 Lexicon 页面或顶层入口。

## 一、问题

分析完成后系统只产出图谱本体：① `entity_embedding` 向量索引空置（写入门无 LLM 依赖是对的，但 enrichment 通道缺失）；②「文、表、册」三类产物无自动产出，能力一的「图文表册」承诺只兑现四分之一；③ 术语册（GOAL 钦定的第四类一等产物、人机接口层）完全不存在。

## 二、候选方案

- **A：分析 worker 内联生成产物。** 否决：把 LLM 依赖塞回事实层（违反原则一），且产物生成耗时会拖死分析吞吐。
- **B：产物 = 队列任务，编排器只做派发与登记（选定）。** 复用既有 `jobs` 表 SKIP LOCKED + LISTEN/NOTIFY 通道（生产已验证的并发底座），新增产物类 job type；`pkg/artifact` 编排器在分析成功后派发四轨任务并跟踪登记。
- **C：等 M4 事件总线再做。** 否决：M2 用既有 `InsightsPrebuilder` 同款接缝（job 成功后触发）即可，不为此提前实现 D8；M4 落地后编排器触发源切到事件总线，接口不变。

## 三、目标架构

```text
analysis job 成功（worker，既有触发点）
  └→ pkg/artifact Orchestrator.Dispatch(projectID, analysisVersion)
       ├─ enrichment 轨：job(artifact.enrich)    —— 节点 embedding 补写（智能层衍生物）
       ├─ 册 轨：     job(artifact.lexicon)      —— 概念抽取→LLM 归一→三级映射→md+csv
       ├─ 文 轨：     job(artifact.profile)      —— 项目画像（源码事实解剖报告）
       └─ 表 轨：     job(artifact.diagram)      —— 架构图（draw agent + 引擎 skill）
       （图 轨 = 既有图谱浏览 + insights 预计算，已存在，登记进同一 ArtifactRun 视图）
产物注册（强制双形态）：Space 文件（人读）+ 结构化行/查询 API（机器），缺一不得登记完成
```

### 1. 数据模型骨架

- `artifact_runs`：`project_id + analysis_version + track` 唯一；`status(pending|running|succeeded|failed|skipped)`、`attempt`、`error`、`started_at/finished_at`、产物引用（space_item_id / lexicon 行数等）。幂等重入键即该唯一约束。
- `lexicon_terms`：`project_id`、`analysis_version`、`scope(project|module|file)`、`scope_ref`、`term`、`definition`、`aliases jsonb`、`domain`、`evidence jsonb`（图谱节点 id / 文件:行 锚点数组）、稳定键 `(project_id, scope, scope_ref, term)` 唯一——跨版本 upsert 保 term 身份稳定，避免每次分析全量翻新。
- 术语册导出物：`lexicon.md` + `lexicon.csv` 落项目 Space（CAS）；机器形态 `GET /projects/:id/lexicon`（分页 + scope/domain 过滤），为 M3 的 MCP `lexicon_lookup` 预置同一查询层。

### 2. 术语册引擎（pkg/lexicon）——复现级概念词汇（2026-06-12 定义修订）

> **修订记录**：首版实现做成了「实现清单注释」（逐文件/函数解释"这是什么"），dogfooding 后用户纠偏为以下定义。**再修订（2026-06-12）**：首版实现不作废——改名为**符号册（Symbol Glossary）**保留，作为术语大模块下与概念术语并列的子模块（逐模块/文件/函数的实现注解，兼作代码导读索引与概念词条的 evidence 底座）。数据模型以 `entry_kind(concept|symbol)` 区分共表存储；前端术语页双 tab；导出分 lexicon.md（概念 + Reconstruction Prompt）与 symbols.md/csv 两套。canonical 的「术语」指概念层。

**术语的定义**：领域专家描述该对象时使用的专业词汇——概念、方法、状态、方法论、模式——抽象、概括、凝练。**质量判据 = 复现性**：把某 scope 的术语组装成一份 prompt，应能让另一个大模型尽可能完整地复现原物（页面→布局/组件/特性词汇；后端模块→架构模式/并发原语/不变式词汇）。术语册不是符号清单：函数与文件是**证据**，不是词条。

**词条结构**：`term`（canonical 专业词）+ `category`（概念/方法/状态/方法论/模式）+ `definition`（领域通用义）+ `usage`（在本项目中的具体体现）+ `evidence`（图谱节点/文件锚点）。三级 scope 含义随之修订：项目级=架构风格与贯穿性方法论；模块级=该模块的模式与概念组合；文件/页面级=布局、组件、特性的专业描述（仅对值得单列的关键对象，不逐文件穷举）。

**唯一主源原则（2026-06-12 用户钉死）**：**所有层级的术语只有一个来源——源码本身**（图谱事实：包结构、调用拓扑、类型关系、符号）；README/文档仅作补充（命名口吻、领域背景），绝不充当任何层级的原料主源。蒸馏自底向上分层：文件/符号级事实 → 模块级概念 → 由「全图结构 + 模块级概念聚合」蒸馏项目级概念。

**两段式（保留，目标改变）**：
1. **证据采集（确定性，零 LLM）**：批量读事实层——模块结构、关键符号、依赖关系——作为蒸馏的**原材料与锚点**（按项目模块边界过滤，路径规范化）；README/注释仅作补充通道并标注来源。
2. **概念蒸馏（智能层）**：LLM 基于证据**蒸馏抽象模式与领域概念**，而非逐符号注释；项目级桶的输入 = 包级拓扑摘要 + 模块级概念集合（自底向上），不以文档为主料；只允许产出可被证据支撑的词条（无锚点拒收）；按 scope 分桶、token 预算与拆桶纪律沿用。

**复现 prompt 视图**：术语册按 scope 提供「组装为 reconstruction prompt」的导出形态（md 分节）。**复现性是质量判据但不做自动判定**（2026-06-12 用户决策：自动复现对照量大且复杂，推迟另行设计）；现阶段验收 = 人工抽样过目，以「这组术语能否支撑复现」为审视角度。

### 3. 文 / 表轨

走统一 Harness 既有能力：文轨 = profile 轨 + 平台默认写作范式（产出「项目画像」一篇，绑定项目 Space）；表轨 = draw agent + 引擎 skill（产出架构总览图一张入项目图集）。v1 目标是「真实引擎、可用质量、全自动」，质量打磨靠范式迭代，不在本 ADR 内卷。

### 4. 文轨更名 profile 并与 Profile Card 合一（2026-06-12 增补）

原 M2 文轨命名为 `readme`，这会与项目作者自带的 README 自述混淆。自本增补起，产物意义上的文轨统一更名为 `profile`：`artifact_runs.track=profile`、`jobs.job_type=artifact.profile`、导出路径 `artifacts/<analysis_version>/profile/project-profile.md`，中文产品文案统一为「项目画像」。

Profile Card 不再是一条独立 agent 会话生成链。概览页 Profile 区块的内容本体改为最新 `profile` 轨产出的 Markdown；生成中、失败、缺失等状态直接来自 `artifact_runs(profile)`。旧链路中的结构化能力不丢失：耦合报告与复杂度报告并入 `pkg/artifact` 的确定性证据包，再由项目画像范式要求在「模块耦合、复杂度与维护风险」章节中呈现。

手动刷新统一走产物轨重跑接口：`POST /projects/:id/artifacts/tracks/:track/rerun`。接口只允许 owner 触发，取最新成功代码分析 job 作为 `analysis_version`，若同项目、同版本、同轨已 pending/running，则返回冲突并拒绝重复入队。旧 `/projects/:id/space/profile-card/regenerate` 与 `/cancel` 生成入口退役。

## 四、三高设计（硬性章节）

**高并发**：四轨全部走 `jobs` SKIP LOCKED（多 worker 安全争用，既有机制）；`artifact_runs` 唯一约束保证同 (project, version, track) 不重复执行，重复派发幂等返回；LLM 轨受全局并发信号量约束（provider 限速保护，复用 generation 侧既有配额机制）；分析高峰期产物任务自然排队，不抢分析 worker 资源（独立 job type，可独立伸缩 worker 数）。

**高性能**：候选抽取纯批量读（单项目一次扫描，无 N+1）；LLM 归一按模块分桶批调用而非逐 term 调用（百万节点项目的候选经词表类型过滤 + 频次截断后进桶）；embedding 补写批量 UNWIND 写回（复用 `writeBatches` 基础设施），向量索引已建；增量：`analysis_version` 键控，仅新版本触发重算，lexicon 稳定键 upsert 做差量合并；导出文件走 CAS 去重。

**高可用**：轨间完全隔离——任一轨失败不影响其他轨与分析本身（`artifact_runs` 单轨 failed，整体视图呈 partial）；失败轨带退避重试（attempt 上限），LLM 不可用时任务滞留队列等恢复，确定性轨（图、enrichment 的批写部分）不受 LLM 故障影响（原则一）；产物登记 fail-closed：双形态未齐不得置 succeeded；可观测：每轨 duration/status/attempt Prometheus 指标 + `/tasks` 监控页接入，队列深度纳入既有 worker 指标。

## 五、迁移与回滚

纯新增（两张表 + job type），无存量迁移；回滚 = 停止派发 + 表保留。`artifact_runs` 建表走 AutoMigrate，无 assetcore 步骤需求。

## 六、切片（执行单另出）

S1 编排器 + job types + artifact_runs + 触发接缝；S2 enrichment 轨（embedding 批写）；S3 lexicon 两段式 + 存储；S4 导出 + API + Space 内「术语册」入口；S5 文/表轨接线；S6 dogfooding——对 code-scalpel 自身全量跑一遍，术语册交用户人工过目（质量首闭环）。

## 七、验收（症状级）

真实仓库分析完成后四轨自动产出且双形态可访问；单轨故意注入失败不影响他轨；同版本重复触发幂等；本仓库术语册经用户过目认可。
