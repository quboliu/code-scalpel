# Code Scalpel 后端领域上下文

本文件补充后端边界的持久化、Agent 执行、调度队列与语义分析语义。跨前后端的产品词只由根 [`../CONTEXT.md`](../CONTEXT.md) 定义；导航与阅读顺序见 [`../CONTEXT-MAP.md`](../CONTEXT-MAP.md)。

本文件中出现的 Go 类型、包名和表名是当前实现投影，不用来反向创造新产品词。

## Document 创作与版本持久化

**Plan（意图规格）**
一次 Document 创作或修订的结构化输入，可包含目标、操作意图、源 Codeset、参照、输出语言与 Web 策略。Plan 描述“要什么”，不是最终内容。当前持久化投影为 `DocCreationPlan`。

**Proposal（修订建议）**
Agent 对某一 Document 提出的可评审内容变更。Proposal 必须保留它基于的 Revision 与溯源上下文；应用成功后产生新 Revision。当前持久化投影为 `DocumentChangeProposal`。
_Avoid_: 把 Proposal 本身当成 Revision，或绕过 base Revision 直接覆写 Document。

**Proposal finalization（Proposal 终态化）**
Proposal 从 `pending` 移入 `applied`、`rejected` 或 `conflicted` 的生命周期转换。`applied` 必须同时记录产生的 Revision；其他终态不产生 Revision。

**Pending Proposal application（待应用结果）**
通过 pending 状态、base Revision、Markdown patch 与非空正文校验后的中间结果。它仍未持久化，不得与新 Revision 等同。当前构造位于 `pkg/api/doccreation/proposal_apply.go`。

**Current Revision draft（当前 Revision 写入草稿）**
将待创建 Revision 与同源 Document updates 绑在一起的内部写入契约。Revision 内容、snapshot 与 Document 的 markdown/word count 更新必须由同一 body 派生。
_Avoid_: 让 caller 分别组装 Revision 与 Document updates，将一致性责任外泄。

**StudioNode（Studio 树节点）**
个人 Studio 工作区的薄树层，持久化在 `studio_nodes`。`folder` 节点只组织层级；`document` / `diagram` 节点通过 `ref_id` 指向真正的 `documents` / `diagram_sets` 资产行。树的授权真源是 `owner_id`，树节点本身没有公开可见性。
_Avoid_: 在 `studio_nodes` 里再存一份 Document/Diagram 内容，或把 StudioNode 当成可发布资产。

## Agent 执行与上下文

**统一 Agent Harness**
所有 Agent 工作面共用的流式 tool-use 执行内核。不同工作面保留各自 UI，但通过 registry 决定本次执行可用的 Tool 与上下文。
_ADR_: [`docs/adr/0016-unified-agent-harness.md`](docs/adr/0016-unified-agent-harness.md)。

**Conversation（会话）**
一条可持续、可分叉的 Agent 会话身份。多工作面的 scope 由 `{surface, entity_id?, user}` 限定；跨工作面传递上下文使用结构化引用，不默认合并会话轨迹。

**Raw trajectory（原始轨迹）**
用户、assistant、tool call 与 tool result 的权威持久化记录。运行时投影或压缩不得覆写这份原始轨迹。

**ContextSession（上下文会话模块）**
一次 Agent run 对会话历史、记录、Prompt 预算、完整 turn 投影、压缩与恢复的单一所有者。Agent loop 只通过 `Open / Record / Prepare` 契约使用它；存储、摘要器和 token counter 留在 Adapter 边界后。当前实现位于 `pkg/agent/contextmanager/`。

**Prompt projection（Prompt 投影）**
`ContextSession.Prepare` 从 raw trajectory 为一次 provider call 派生的预算内视图。它可以隔离进程中断留下的不完整尾 turn，但不得伪造 tool result，也不得反写权威轨迹。

**Agent Session 终态与执行取消**
Session 的 `success` / `failed` / `canceled` 由数据库条件更新裁决，活动态才能进入终态；迟到的执行结果不得覆盖已提交终态。事件只能报告已持久化结果。重复取消可幂等返回实际状态，不代表已经完成的会话被撤销。

Engine 在执行开始时持有进程内 cancel handle，用户取消先持久化再通知执行 context。它提供同进程合作式取消，不是跨实例租约，也不能撤销工具已经完成的外部副作用。异步执行不因 HTTP 连接断开自动停止；后台子执行的父子取消策略须单独说明。实现锚点：`pkg/agent/session_lifecycle.go`、`session.go`、`broadcaster.go`。

**Automatic compaction（自动压缩）**
Prompt envelope 超过 soft limit 时的正常窗口管理路径。压缩必须对完整 turn 生成 summary checkpoint，且新投影必须 pairing-valid、严格变小并不超过 hard limit；无进展时 fail closed。

**Composer Context Resolution（Composer 上下文解析）**
将 Composer 发出的结构化 `@` 引用解析为一次 Agent run 可消费上下文的后端边界。它集中处理 kind/id、owner 权限、版本引用、inline/handle 策略和预算；各 Agent surface 只负责把解析结果适配到自己的 prompt/tool 契约。当前实现锚点为 `pkg/composerctx/`。

## Routine 与后台任务

**Routine（定时例程）**
一个 owner-scoped、自包含、可调度的循环任务定义。它在同一条记录内表达执行内核、参数、调度、属主、来源与状态；不是“定义 + 用户绑定”两层模型。
_ADR_: [`docs/adr/0017-scheduled-routine-execution-and-safety-model.md`](docs/adr/0017-scheduled-routine-execution-and-safety-model.md)。

**Routine Run（例程运行）**
Routine 被 scheduled 或 manual 触发后的一次执行实例。Agentic Routine Run 可关联 Agent Session；确定性 handler Run 可关联 Job。Routine 是定义，Run 是一次执行，两者不可混用。

**Routine Origin（例程来源）**
表示 Routine 是由平台 `system`、用户 `user` 或 Cody `cody` 创建的监控维度。Origin 不表示 Routine 内部选用哪个 Skill 或 handler。

**Job（后台任务）**
由 PostgreSQL `jobs` 表承载、被 worker 异步执行的一次工作。`job_type` 区分分析、深度富化、图索引、产物生成、Hook 与布局重建等处理器；`language`、priority 与 queue lane 定位可认领范围。

**Job claim（任务认领）**
worker 在事务中用 `SELECT ... FOR UPDATE SKIP LOCKED` 从可用的 `pending` Job 里原子认领一条，并将其转为 `processing`。同一 Job 不得被两个 worker 同时认领。

**Job heartbeat（任务心跳）**
worker 在执行期间刷新 `locked_at`，证明认领仍活跃。heartbeat 失败是可观测的执行风险，不是成功证据。

**Retry / stale recovery（重试 / 超时恢复）**
可重试错误把 Job 退回 `pending`，设置 `available_at` 并按尝试次数退避。超过 lock timeout 的 `processing` Job，若仍有额度则重新入队，若已耗尽则转为 `failed`；不得永久卡在 `processing`。

**Project analysis lock（Codeset 分析锁）**
同一 Codeset 的分析执行使用 PostgreSQL advisory lock 串行化，并以独立 heartbeat 监测连接活性。该锁与 Job claim 是两层不同的并发边界。

## 语义分析与图谱产物

**IR（中间表示）**
多语言分析引擎产生的统一语义图契约，当前权威 schema 是 `proto/ir/v1` 的 `AnalysisResult` 与其 node/edge enum。
_ADR_: [`docs/adr/0001-vocabulary.md`](docs/adr/0001-vocabulary.md)。

**IR well-formedness contract（IR 良构契约）**
对 node id、node/edge 词表、domain/range、出度、悬空边与自环等不变式的单一检测来源。`pkg/ircontract` 负责检测；图写入门和测试可对同一 violation 采用不同处理策略，但不得复制两套检测逻辑。

**World Coordinates（世界坐标）**
图谱可见实体共享的固化语义坐标系，由后端布局管线计算与持久化。前端可以做呈现投影，但不得把投影写回成第二套语义布局。

**FileRegion（文件地块）**
某一 file 在图谱地图中的最终可见几何边界，是 symbol 布局、点击命中、内部道路与边界出入口的几何真源。`buildingRects` 等矩形只能是生成种子或缺失时的兜底。
_ADR_: [`docs/adr/0025-graph-map-file-region-geometry.md`](docs/adr/0025-graph-map-file-region-geometry.md)。

**Road Network（路网）**
从语义关系与固化几何生成的统一可路由道路产物。RoadSegment 是可引用的道路段；RelationshipPath 是某条语义关系在路网上的完整有序路径。前端的高亮和 LOD 必须消费同一 RelationshipPath，不重算第二条路。
_ADR_: [`docs/adr/0024-unified-graph-road-network.md`](docs/adr/0024-unified-graph-road-network.md)。

**RoadSegment（道路段）**
路网中拥有稳定 `segmentId`、几何、流量与道路分级的最小共享高亮单位。它可被多条 RelationshipPath 复用，因此方向不属于 RoadSegment 本身。

**RelationshipPath（关系路径）**
一条具体图谱关系在 Road Network 上的归属事实，记录 source/target、关系类型、方向与经过的 `segmentIds`。点击高亮必须从 RelationshipPath 取道路段，不在前端临时补画 focus line。

**Relationship Neighborhood（关系邻域）**
由语义边决定的实体局部邻近关系，是 Package Island 和布局解释的主要证据。Layout Anchor 可影响初值或软约束，但不得覆盖与关系邻域冲突的强证据。

**Layout Anchor（布局锚点）**
系统或用户给布局的参考位置约束，例如入口文件、核心包或人工确认位置。它是软约束，不是覆盖关系事实的坐标真源。

**Map Road Artifact（地图路网产物）**
一个可版本化、可缓存、可直接供前端消费的路网结果，包含 RoadSegment、RelationshipPath 及所需索引。它是后端布局/路由管线的输出，不是前端临时状态。

## 当前实现锚点

| 语义 | 当前源码锚点 |
| --- | --- |
| Document / Revision / Proposal | `internal/models/document.go`、`internal/models/doc_creation.go`、`pkg/api/doccreation/` |
| Studio 个人树 | `internal/models/studio_node.go`、`pkg/api/studio/` |
| Agent context | `pkg/agent/context_manager.go`、`pkg/agent/contextmanager/` |
| Composer context | `pkg/composerctx/` |
| Routine / Run | `internal/models/routine.go`、`pkg/agent/tools/routine_tools.go` |
| Job / Queue / Worker | `internal/models/job.go`、`pkg/queue/postgres_queue.go`、`pkg/worker/` |
| IR 契约 | `proto/ir/v1/`、`pkg/ircontract/`、`pkg/graph/neo4j/validate_ir.go` |
| 地图路网 | `pkg/api/graph/`、`docs/adr/0023-0027` |

## 维护规则

- 上表路径是查证入口，不是永久 API；重构后同一任务内同步更新。
- 产品词冲突时以根 `CONTEXT.md` 为准；实现状态冲突时以当前源码、生成契约和运行产物为准。
- 历史 `workbench` 命名只能作兼容标识；新实现和新文档使用 Studio。
- ADR 可以描述目标契约，但“已完成”必须另有源码/测试/运行证据。
