# 05 架构深化评审交付

## 文档信息

- Task ID：`202608190903-architecture-deepening-review`
- 需求标题：Code Scalpel 架构深化复审
- 日期：2026-08-19
- 负责人：Codex

## 结论摘要

本轮只读业务 Implementation。上次架构评审 commit `ca4cdbe1` 至当前 `46a7ae73` 的 `backend/` 与 `frontend/` 差异为空；因此本轮是基于更强反证的重排，不是将旧候选换名重报。

候选集的两个实质变化：

1. 新增 **Unified Agent stream 语义投影 Module**；backend 产生 `error_message`，两个真实 frontend Adapter 读取 `error`，跨端 wire-shape 错位是源码直接事实。
2. 撤下旧 **HTTP contract Module** 候选；当前更像双份 spec 与独立 gate 的同步／迁移债，还没有一个共同 Interface 可供深化。

以下按“证据确定性 × 用户／数据风险 × Leverage”排序。每项 Solution 只描述所有权变化，本阶段不设计具体 Interface。

## 1. Unified Agent stream 语义投影 Module

**Files**

- `backend/pkg/agent/broadcaster.go:43-48`：Agent terminal payload 的 canonical 字段为 `error_message`。
- `backend/pkg/api/agent/handler.go:321-347` 与 `backend/pkg/api/cody/handler.go:186-211`：直接转发 Agent event。
- `backend/pkg/api/drawchat/service_unified.go:206-361`、`backend/pkg/api/graph/unified_qa.go:179-268`、`backend/pkg/api/studio/edit_service.go:160-231`：Draw、Graph 与 Studio 拥有各自语义投影。
- `frontend/src/lib/sse.ts:14-85`：已有深的 framing Module，但只产生 `event: string` 与 `data: unknown`。
- `frontend/src/stores/cody/message-actions.ts:249-257` 与 `frontend/src/components/codeset-workspace/CodesetChatSidebar.tsx:211-213`：两个生产 reducer 都读 `data.error`。
- `frontend/src/lib/studio/drawAgent.ts:54-84`、`frontend/src/lib/studio/studioEdit.ts:87-117`、`frontend/src/components/tasks/task-row.tsx:20-50`：更多真实 Adapter。

**Problem**

framing 的 Depth 已经形成，但 event vocabulary、payload、terminal 和 error 语义仍分散在多个 writer 与 reducer。backend 的 `error_message` 与 frontend 的 `error` 已经产生确定的 wire-shape 错位；“真实错误原因会退化为通用错误”是结构推理，本轮未在 deployed 路径复现症状。

**Deletion test**

删除 `frontend/src/lib/sse.ts` 会使 framing 复杂度回流到多个调用端，所以它已经有 Depth。目标语义投影 Module 仍缺失；不建立它，event 语义会继续在 Agent、Cody、Draw、Graph 与 Studio Adapter 中重建。

**Solution**

让一个 Module 拥有 canonical Agent stream event、payload 与 terminal 语义，再由每个 workface Adapter 投影到自己的 vocabulary；保留 Draw、Graph 与 Studio 的差异，不把它们抹平。

**Benefits**

- **Locality**：wire shape、terminal 与 error 规则在一处修改。
- **Leverage**：同一份语义覆盖 Agent、Cody、Draw、Graph 与 Studio，而不取消各 Adapter 的产品 vocabulary。
- 测试可以 backend 产生的真实 frame 穿过同一 Interface，验证每个 Adapter 的 success、error、cancel、late-subscribe 与 terminal 投影。
- 它完成 accepted ADR 0016 的统一流式循环／多 workface Adapter 决策，不重开该 ADR。

## 2. Creation capability 的 Canvas 内容提交与异步工作归属 Module

**Files**

- `frontend/src/lib/studio/contentCommit.ts:1-8`：现有 Module 只有类型别名。
- `frontend/src/components/studio/StudioShell.tsx:155-164,267-425`：实际拥有 timer、revision、load-failure 写闸门、save、switch 与 flush。
- `frontend/src/components/studio/AiPanel.tsx:372-405,536-633`：Diagram stream 与 Document generation 有 node 守卫，Cross-type generation 与 Proposal apply 没有对等归属／中断。
- `frontend/src/components/studio/editors/DrawioBoard.tsx:249-254` 与 `ExcalidrawBoard.tsx:79-97`：editor Adapter 直接消费 origin／revision。
- `frontend/src/lib/studio/realStore.ts:105-112` 与 `spaceStore.ts:143-156`：两个 storage Adapter 的版本语义不对等。

**Problem**

CONTEXT 中 Document 只指 Markdown，所以旧名“Studio Document 内容生命周期”错包 Diagram，应改用 Canvas。真正的 load、switch、write eligibility、ordering、AI stream／final、Proposal apply、flush 与 late-result rejection 分散在 React 壳和 editor Adapter。Cross-type 与 Proposal 的迟到结果风险是静态结构推理，未宣称已运行复现。

**Deletion test**

删除 `contentCommit.ts` 并内联三个类型，生产行为不变，证明现有 Module shallow。删除目标 Module，Shell、Canvas editor、Diagram stream、Document Proposal 与 Cross-type generation 都必须重建 node 归属、加载可信度、半成品禁写、flush 与迟到写入规则，可以获得明显 Depth。

**Solution**

让一个 Module 完整拥有当前 Canvas 内容的 load、switch、write eligibility、commit、flush、conflict／recovery 及 node 归属语义；storage 与 editor family 留在 Seam 后作 Adapter。

**Benefits**

- **Locality**：数据安全、写入顺序与迟到结果规则集中。
- **Leverage**：同时覆盖 Markdown、DSL、Draw.io、Excalidraw，及用户输入、AI stream／final、Proposal apply 与 Cross-type generation。
- Interface 测试可用 fake clock／deferred promise 覆盖 load failure、切文件、乱序保存、OCC conflict 及两条迟到结果路径；保留现有 Shell 测试和 Studio ST 作真实路径验收。
- 符合 ADR 0008、0010 与 0032；不把 Studio 变成资产归属容器。

## 3. Durable work lease 生命周期 Module

**Files**

- `backend/pkg/queue/postgres_queue.go:50-155,179-245`：已有 claim、attempt、heartbeat、terminal 与 stale recovery，但 terminal／heartbeat 只按 Job ID／status 更新，没有 owner／fencing token。
- `backend/internal/models/generation_run.go:15-41` 与 `backend/pkg/generation/processor.go:120-170`：Generation Run 无 lease、attempt 或 recovery。
- `backend/pkg/hooks/processor.go:71-180` 与 `backend/pkg/worker/worker.go:46-52,321-344`：Hook 重写 lifecycle，却被通用 recovery 明确排除。
- `backend/pkg/artifact/processor.go:188-281,532-647` 与 `backend/pkg/paradigmextraction/queue.go:138-234`：各有私有 lifecycle Implementation。
- `backend/pkg/routine/scheduler.go:62-98,137-160` 与 `dispatcher.go:85-122`：Routine 的 fire／advance 没有同一显式事务，handler Run 没有崩溃恢复路径。

**Problem**

持久工作的 Interface 语义散落在至少五套 Implementation；有的完整，有的缺 heartbeat／recovery，有的缺 attempt fencing。“旧 worker 在重认领后仍可写终态”及 Routine 多实例风险是结构推理，需在设计阶段用 PostgreSQL 运行产物证伪。

**Deletion test**

删除现有 Queue Module，claim、heartbeat、retry、terminal 与 recovery 会重新散回 worker，证明它已有 Depth。删除目标 durable work lease Module，同样复杂度会在 Generation、Hook、Artifact、Paradigm 与 Routine 各自重建。

**Solution**

让一个 Module 统一拥有认领所有权、heartbeat、attempt fencing、重试退避、取消、终态化及 stale recovery；各类 Job／Run 保留领域 Adapter。

**Benefits**

- **Locality**：崩溃、重复执行与 late-terminal 规则集中。
- **Leverage**：覆盖 Job、Generation Run、Routine Run、Artifact 与 Paradigm。
- 共享 Interface contract suite 可专门验证旧 attempt 不得覆盖新 attempt、多 worker 认领、进程重启及耗尽重试。
- 不冲突 ADR 0017；该 ADR 仍为 `proposed`，候选为其多实例不重复语义提供 Depth。

## 4. Platform Event 原子提交 Module

**Files**

- `backend/pkg/events/events.go:52-90,202-211`：event log 另行 append，`PublishBestEffort` 吞掉失败只记 warning。
- `backend/pkg/worker/worker.go:403-449` 与 `backend/pkg/artifact/processor.go:304-362`：先完成状态，再发布 Platform Event。
- `backend/pkg/routine/dispatcher.go:132-179`：`FinalizeRun` 忽略事务错误，然后仍发布 finished event。
- `backend/pkg/paradigmextraction/analysis_completed.go:13-37` 与 `dispatcher.go:38-40,217-224`：`analysis.completed` 是 Codeset Paradigm extraction 的 durable 输入，相关 backfill 默认关闭。

**Problem**

event log Implementation 本身 durable，但产生 event 的领域状态转换与 append 不属于同一提交语义。因此可能出现状态已成功而 durable event 丢失，或 Routine 状态写失败却对外投影 finished。

**Deletion test**

删除 `PublishBestEffort` 只会让每个调用端多写一次 `Publish + warning`，证明当前 producer Module shallow。删除目标 commit Module，事务一致性、幂等与失败语义会在 Worker、Artifact、Routine 与 asset lifecycle 重复出现。

**Solution**

深化 events producer Module，使领域状态转换与 durable event append 属于同一提交语义；数据库 notify 仍可保持 best-effort。

**Benefits**

- **Locality**：状态／event 一致性、幂等和失败语义集中。
- **Leverage**：一次实现支撑多个终态化调用端及未来 Hook／asset lifecycle。
- fault-injection contract 可验证“状态写失败无 event、append 失败无状态、重试不重复、notify 失败不损害 durable append”。
- 不冲突现有 accepted ADR；它强化 ADR 0019 的 Publish lifecycle 与 ADR 0017 的 Routine Run 可观测性。

## 5. Capture bundle Module

**Files**

- `frontend/src/lib/studio/captureBundle.ts:10-55`：当前 Interface 只含 source、原始 geometry、comment 与 `selectedText`，Implementation 只做 bbox 映射。
- `frontend/src/components/studio/AiPanel.tsx:583`：唯一生产调用传入空 source／annotations。
- `frontend/src/components/studio/AnnotationOverlay.tsx:152-181`、`CanvasPane.tsx:169-225,298-319`：真实 normalized region、semantic capture、target 与 image 组装在外部。
- `frontend/src/components/studio/AiPanel.tsx:316-355,407-443` 与 `frontend/src/lib/studio/studioEdit.ts:50-74`：fail-loud 与 transport projection 有两套。

**Problem**

现有 Capture bundle Module 看似 canonical，真实 Canvas annotation 路径却绕过它；semantic target、normalized region、image、fail-loud 和 transport projection 没有 Locality。CONTEXT 将 reference 列为 Studio AI panel 的另一份输入，本候选不预设它必须并入 Capture bundle。

**Deletion test**

删除 `captureBundle.ts` 并在 Cross-type generation 内联空对象，真实 Canvas annotation 行为不变，证明现有 Module shallow。删除目标 Module，每个 editor family 与 AI transport Adapter 都要重写有效表示合并、fail-loud 与投影规则。

**Solution**

让 Capture bundle Module 拥有一次 Canvas annotation 发送前的完整组装、验证、语义／视觉表示合并及 transport projection；editor family 差异留在 Adapter Implementation。

**Benefits**

- **Locality**：semantic resolution、visual capture、fail-loud 与 projection 集中。
- **Leverage**：同一测试面覆盖 Markdown、DSL、Draw.io 与 Excalidraw。
- 补 Interface family matrix，再保留现有 annotation ST 验证真实请求与 fail-loud。
- 它落实 accepted ADR 0031 的 semantic-first、optional image、fail-loud 与 source integrity；但 A′ 要求的 controlled SVG／`data-cell-id` 已与现行 iframe DOM + XML geometry Adapter 漂移。如选此项，先补 amendment／supersession，不盲目恢复过时 Implementation。

## 6. Unified asset lifecycle Module

**Files**

- `backend/pkg/assets/publish_pointer.go:16-106`：共享 Publish／Unpublish 骨架；只有 dummy 测试 Adapter，无生产调用。
- `backend/pkg/api/doccollection/repository_gorm.go:265-343` 与 `backend/pkg/api/diagramset/publish_service.go:17-142`：Document 与 Diagram 仍各自实现 lock、OCC、冻结帧、pointer 与 visibility。
- `backend/pkg/api/doccollection/service.go:472-531` 与 `backend/pkg/api/diagramset/service.go:368-416`：Fork 仍有两套组装。

**Problem**

当前 lifecycle Seam 只有一个 dummy Adapter，仍属 hypothetical seam；真正的不变式留在 Document 与 Diagram 调用端重复。`Scope` 与 `ForkGuard` 已有多个真实 Adapter，值得保留；浅的是尚未接通的 lifecycle 部分。

**Deletion test**

删除 `publish_pointer.go` 及 dummy 测试，生产 Publish／Unpublish 不变，证明现有 Module shallow。删除接通后的目标 Module，lock、owner、冻结帧、pointer、visibility、OCC 与 Fork 血缘会在至少两个 Adapter 中重现。

**Solution**

让 asset lifecycle Module 真正拥有 Publish、Unpublish 与 Fork 的共通事务及不变式；Document 与 Diagram 成为首两个真实 Adapter，只保留各自 Revision／Version 与 builtin 差异。

**Benefits**

- **Locality**：快照发布、私有草稿与 Fork 血缘集中维护。
- **Leverage**：Document／Diagram 先共享，后续 Paradigm、Skill 与 Routine 可复用。
- 将现有两套测试收敛为 lifecycle Interface contract，由两个真实 Adapter 共跑；类型测试只保留差异。
- 这是完成 accepted ADR 0019，不重开决策。

## 7. Creation capability storage Module

**Files**

- `frontend/src/lib/studio/store.ts:70-89`：`StudioStore` Interface 同时含 tree／content／mutation 与 Publish／Unpublish。
- `frontend/src/lib/studio/realStore.ts:59-126`、`spaceStore.ts:78-175`、`mockStore.ts:35-115`：Real、Space、Mock 三个真实 Adapter。
- `frontend/src/lib/studio/spaceStore.ts:159-168`：upload 被排除在 Interface 外，Publish／Unpublish 是 silent no-op。
- `frontend/src/components/studio/StudioShell.tsx:559-580`：调用端需要识别 concrete Space Adapter 才能 upload。

**Problem**

整体 `StudioStore` 对 tree／content 已有 Depth，但“当前 scope 可执行哪些操作”这一段 shallow：Interface 多出无行为的 Publish／Unpublish，却缺少真实 upload；调用端反向依赖 concrete Adapter 身份。

**Deletion test**

删除整个 `StudioStore`，三个调用路径会在 Shell 重现，证明核心 Module 值得保留。删除 Publish／Unpublish 及 Space no-op，当前生产行为不变；删除 concrete upload check 后，现有 Interface 又无法表达 upload。机会是深化浅的 capability 部分，不是推翻整个 Module。

**Solution**

让 Creation capability storage Module 自己表达并执行当前 scope 的可用操作；不支持的操作给出明确结果，不由调用端识别 concrete Adapter，也不 silent no-op。

**Benefits**

- **Locality**：个人 Workspace tree 与 Codeset Space 的 scope policy 留在各 Adapter。
- **Leverage**：StudioShell 只保留一条调用路径，后续新增操作时不再扩散 concrete check。
- 对 Real／Space／Mock 共跑同一 Interface contract，Shell 只验证用户可见门控。
- 符合 ADR 0032 的 Studio／Space 语义及 ADR 0010 的存储分离决策。

## 不列为本轮候选

### HTTP contract

两份 spec 分别被两套 gate 消费，并没有共同 Interface。backend spec 只覆盖 21 paths，frontend spec 覆盖 221 paths；backend gate 仅验证 path 子集，实际运行结果为 `21 paths / 242 registered routes`。另外，旧 Diagram publish `{}` 反例是无生产调用的 `StudioStore.publish`；真实 Diagram publish Adapter 已传 `expected_version_no`。

因此它应当作 contract authority／conformance 整治计划，不应把“新建一个尚不存在的共同 Interface”包装成现有 Module 深化。

### Diagram Engine capability

七个 frontend `EngineAdapter` 与 backend 的 validation／thumbnail／Engine Skill 仍证明这是高 Leverage Seam，但它已在 `202606072246-improve-codebase-architecture` 评审中明确提出，而本轮又无 business Implementation 变化。本文将它标记为持续未收口的 residual，不伪装成新发现。

### Unified Tasks

`useUnifiedTasks` 已有统一类型、六来源 Adapter、归一化和 source-health／stop 测试。Deletion test 会使复杂度回流，证明它已具 Depth，不应再列候选。

## 验证与闭环

- 已完整读取适用的 CONTEXT 与 ADR 0008、0010、0016、0017、0019、0031、0032。
- 三路 Explore 与主 agent 交叉复核得到一致结论；主 agent 对关键错位与反例另行验证。
- 未修改 business Implementation，未启动服务，未读取 BUILD／data／外部参考区。
- 未运行业务测试；这是只读架构取证，唯一可执行门禁是 backend OpenAPI drift script，已通过但仅能证明 path 子集。
- 如选定候选，下一阶段进入 grilling loop，再共同确定约束、Seam、Interface 形状、保留测试及 CONTEXT／ADR 写入。
