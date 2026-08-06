# Code Scalpel 架构认知图与 Deepening Backlog

## 这份文档是什么

这是本次任务的主产物：一份可以用于面试复盘、架构讲解和下一轮重构选题的架构认知图。它不是代码改动方案，也不是 PRD；它把当前代码库按产品语义、运行链路、数据边界、前后端 Module、已知浅层区域和 deepening 候选整理成一张可讲清的地图。

## 一句话架构

Code Scalpel 是一个围绕 Codeset 的智能软件理解平台：用户把代码集导入系统，worker 把源码分析成知识图谱，后端把图谱、文档、图集、空间资产和统一 Agent Harness 暴露成 API，前端用 Codeset / Workbench / Studio / Market / Cody 等 surface 组织成可交互的分析与创作体验。

## 面试讲解主线

### 1. 产品主线

用户入口不是单一 IDE，而是一组面向软件理解与资产沉淀的 surface：

- Codeset：代码集，是源码分析与代码知识图谱的根对象。
- Space：代码上下文沉淀区，保存文件、Markdown、CAS blob、发布到 Document 的来源关系。
- Document：Markdown-first 的写作资产，支持 revision、proposal、publish、fork。
- DiagramSet：图集资产，支持 engine source、版本、发布快照、fork/reference。
- Skill / Engine Skill：最终用户可运行的 agent 能力，系统内置 skill 从仓库 `skills/` seed 到数据库。
- Cody / Agent / Advisor / Draw / QA：不同 surface 共享统一 Agent Harness，但入口、上下文和默认引用不同。
- Market / Studio / My Assets：围绕资产可见性、发布、fork、标签和聚合列表建立的资产分发层。

### 2. 后端运行主线

后端是 Go/Gin API server。`cmd/server/main.go` 做配置加载、数据库连接、schema/bootstrap、seed、Neo4j/S3/Redis 初始化和 HTTP server 启动。`pkg/api/router.go` 是当前最大的 composition root：创建 service、handler、Agent runtime、LLM ProviderRegistry、ToolRegistry、contextmanager、background runner，并注册全部路由。

这个设计的优点是启动路径集中，排查依赖时入口明确；缺点是 Runtime Assembly 的 Module 深度不够，新增 provider、tool、surface、migration、seed 时都容易碰同一组大文件。

### 3. Worker 与知识图谱主线

worker 负责把 Codeset 源码变成 IR，再写入 Neo4j：

1. 用户上传源码或 demo seed 生成 Codeset/job。
2. `cmd/worker/main.go` 根据语言和 engine flags 从 Analyzer Registry 解析具体 analyzer。
3. `pkg/worker.Worker` 下载源码、执行 analyzer、计算 fingerprint、增量写 Neo4j、触发 embedding 与 insights prebuild。
4. `pkg/api/graph`、QA、Agent tools 再基于 Neo4j 查询图谱。

这里的 Analyzer Interface 是已有的好 Seam：不同语言 analyzer 是 Adapter，worker 只依赖分析能力而不是具体实现。

### 4. 统一 Agent Harness 主线

ADR 0016 的核心已经落到 `pkg/agent`：

- Engine 是外部 Interface，暴露 `RunSkill`、`RunAskWithContext`、`RunQA`、`RunAdvisorChatWithContext`、`RunDrawChat` 等入口。
- AgentLoop 是执行循环，统一处理 LLM turn、tool calls、deferred tools、context window。
- ConversationStore 把 Conversation / Message 作为统一会话轨迹存储。
- ProviderRegistry 管多 LLM provider 与 component/tool 绑定。
- ToolRegistry 管工具定义、过滤、defer/search。
- contextmanager 管 token budget、tool_use/tool_result 分组和压缩边界。

面试时可以这样讲：系统不是每个聊天入口各跑一套 agent，而是通过 surface-specific prompt/context/reference 适配到一个统一 loop；这减少了消息存储、上下文窗口、工具调用、provider routing 的重复实现。

### 5. 前端主线

前端是 Next.js App Router。主要页面在 `web/app/src/app/(dashboard)`，主要复用组件在 `web/app/src/components`。`web/app/src/lib/api.ts` 是统一 API facade，负责类型、fetch、auth、错误处理和 SSE stream parsing。

共享 Composer 是前端的重要深 Module：

- `components/composer/Composer.tsx` 管输入框、触发解析、候选、命令、引用托盘。
- Cody / Doc / Draw / Code Agent 通过 registry 注入允许的 `@` kind 和 `/` command。
- ADR 0015 的「稳定全集 + surface registry + 当前页默认引用」已经基本落地。

当前前端最大压力点是 `api.ts` 太宽：transport、domain client、DTO、SSE reader 都混在一个 Module 里，导致每个页面看似只调一个函数，实际依赖了很大的 Interface。

### 6. 资产语义主线

资产统一是当前最值得继续深挖的领域：

- Document 用 `published_revision_id` 表达公开快照。
- DiagramSet 用 `published_version_no` 和 `source_kind=builtin` 表达公开库。
- Project/Codeset 用 `visibility=public/private`。
- Skill 和 DiagramTemplate 有 `system/public/private`。
- Studio / Market / Label 分别用自己的查询拼出跨类型资产视图。

这说明 ADR 0013 的方向是正确的，但 Phase 3 还没完全收敛。系统现在缺一个更深的 Asset Policy / Asset Catalog Module 来统一可见性窗口、发布快照、fork/reference、标签和跨类型 listing。

## 面试拷打速答

### 为什么同时用 PostgreSQL 和 Neo4j？

PostgreSQL 保存业务状态和资产生命周期：用户、Codeset、job、Document、DiagramSet、Space、Conversation、Message、发布快照。Neo4j 保存代码知识图谱，因为代码实体和关系查询天然是图遍历问题，例如函数调用、依赖、符号邻域、路径分析。两者不是重复存储，而是 OLTP 业务状态和图查询能力的分工。

### 代码上传后发生什么？

API 创建 Project/Codeset 和 Job，源码包进入对象存储；worker 拉取 job，下载源码，选择 analyzer，把源码转成 IR；worker 做 fingerprint 和增量写入 Neo4j，再触发 embedding 和 insights 预计算；前端通过 graph/files/agent/QA API 消费这些结果。

### 统一 Agent Harness 解决了什么？

它把 Cody、QA、Advisor、Draw、Skill 等入口统一到 ConversationStore、ToolRegistry、ProviderRegistry、contextmanager 和 AgentLoop。这样上下文窗口、tool_use/tool_result、消息轨迹、provider routing、deferred tools 不需要在每个 surface 重写。

### Composer 的关键设计是什么？

Composer 不是业务页面自己的输入框，而是共享 Module。各 surface 只声明允许的引用类型和命令；候选搜索和引用托盘复用同一个交互模型。当前仍可 deepening 的地方是 Reference Resolver：候选、label hydration、owner/public/builtin 校验还分散在前后端多处。

### 当前最危险的语义漂移是什么？

Document 与资产可见性。`CONTEXT.md` 已规定 `Document.markdown` 是真相源、Document Template 是 writing paradigm，但代码注释和 DTO 还保留 Plate JSON / template 旧语义；资产的 public/system/private/published/fork 规则也分散在多个 service。它们是面试和维护时最容易被追问的地方。

## Deepening Backlog

### 1. Unified Asset Policy / Asset Catalog

优先级：高。

文件范围：`pkg/api/market/service.go`、`pkg/api/studio/service.go`、`pkg/api/diagramset/service.go`、`pkg/api/doccollection/service.go`、`pkg/api/diagramparadigm/service.go`、`pkg/api/label/service.go`、`internal/models/*`。

问题：资产可见性和发布策略重复散落。Market 知道 diagram 的 `source_kind=builtin OR published_version_no IS NOT NULL`，Document 知道 `published_revision_id IS NOT NULL`，Skill / DiagramTemplate 又各自处理 system/public/private。这个知识不应由聚合页面和每类 service 反复持有。

Deletion test：如果删除 Market / Studio service，资产策略不会消失，只会散落回 handler 或前端；说明当前 Module 没有隐藏真正复杂度。

Deepening 方向：建立 Asset Policy / Asset Catalog Module，集中表达可见性窗口、发布快照投影、fork 资格、label membership、跨类型 listing。Market、Studio、Composer candidates 都作为 Adapter 使用它。

收益：资产生命周期语言统一，ADR 0013 Phase 3 更容易推进；后续新增资产类型时只接入一处策略，而不是同步修改多个列表和候选查询。

### 2. Frontend API Transport / Domain Client

优先级：高。

文件范围：`web/app/src/lib/api.ts`、`web/app/src/hooks/*`、`web/app/src/stores/*`、各 Workbench 页面与 registry。

问题：`api.ts` 是 3992 行的宽 Interface，混合 DTO、fetch、auth、错误处理、endpoint、SSE parsing 和所有 domain client。stream reader 在 graph QA、agent、advisor 等路径重复。

Deletion test：如果删除 `api.ts`，几乎整个前端瘫痪；但它没有提供足够深的抽象，只是把所有远端调用集中在一个文件。

Deepening 方向：先抽 `transport` 和 `stream` Module，再按 codeset、graph、space、document、diagram、agent、composer 等领域拆 domain client。保留原 `api` facade 作为兼容 Adapter，逐步迁移调用方。

收益：auth/base URL/error/SSE 的变化只在 transport 层；页面依赖变窄，测试可以 mock domain client，而不是 mock 全局大对象。

### 3. Document Truth / Writing Paradigm

优先级：高。

文件范围：`internal/models/document.go`、`internal/models/doc_creation.go`、`pkg/api/doccollection/service.go`、`pkg/api/doccreation/service.go`、`web/app/src/components/doc-collection/*`、`web/app/src/lib/api.ts`。

问题：领域文档说 `Document.markdown` 是真相源，但模型注释仍说 `Content` 是 Plate-compatible JSON。Document Template 的产品语义已经是 writing paradigm，但代码和接口仍有 template/draft/document 多套历史语言。

Deletion test：如果删除 JSONB content 的旧心智，很多调用者仍要知道它为什么存在；说明 legacy adapter 没有被清晰隔离。

Deepening 方向：围绕 markdown-first invariant 收敛 Document Module。先修正注释和 DTO 语言，再把 JSONB content 标为 legacy/optional adapter，最后补发布、revision、proposal、fork、promote 的 invariant 测试。

收益：面试时可清楚解释文档生命周期；后续编辑器替换或写作范式演进不会反复污染核心模型。

### 4. Runtime Assembly / Bootstrap Orchestrator

优先级：中高。

文件范围：`cmd/server/main.go`、`pkg/api/router.go`、`internal/bootstrap/*`、`pkg/agent/tools/*`。

问题：server main 和 router 同时知道 migration 顺序、seed、provider 注册、tool 注册、handler 注册、background task。启动链路集中但过浅。

Deletion test：如果删除 router 中的 Agent wiring，provider/tool/contextmanager/handler 的组装知识没有更合适的归宿。

Deepening 方向：抽 Runtime Assembly 层，内部拆 schema/bootstrap、infrastructure clients、Agent runtime、surface routes、background runners。composition root 保留高层顺序。

收益：启动路径更可测试；新增 LLM provider/tool/surface 不必在同一大函数里穿针引线。

### 5. Composer Reference Resolver

优先级：中。

文件范围：`web/app/src/components/cody/codyRegistry.tsx`、`web/app/src/components/doc-workbench/docRegistry.tsx`、`web/app/src/app/(dashboard)/workbench/draw/components/chat/drawRegistry.tsx`、`web/app/src/app/(dashboard)/codesets/[id]/agent/codeRegistry.tsx`、`pkg/agent/references*.go`、`pkg/api/doccreation/references*.go`。

问题：Composer UI 深度够，但 reference candidates、label hydration、owner/public/builtin 校验分散。不同 surface 反复知道相似的候选 API 和 kind 映射。

Deletion test：如果删除 Cody registry 的 `fetchReferenceLabel`，其他 surface 没有统一 fallback；说明 label hydration 不是共享能力。

Deepening 方向：建立 Reference Resolver Module，统一候选搜索、引用校验、hydrate 和 fallback。surface registry 只声明允许的 kind 与 command。

收益：ADR 0015 的 Composer 语义更完整；fork-first、owner scope、inline context 等规则可以集中测试。

### 6. Graph UI Legacy Module 整理

优先级：中。

文件范围：`web/app/src/components/kg-graph/*`、`web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/*`、`web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/*`。

问题：`kg-graph` 仍 import `_legacy/lib` 类型和布局，而 `_v2` 又强调隔离 legacy。命名和实际依赖关系冲突。

Deletion test：如果删除 `_legacy/lib`，共享 `kg-graph` 会坏；说明 legacy 仍是现役 Module 的隐藏依赖。

Deepening 方向：把共享 graph types/style/layout 提升到正式 visualization Module；`_legacy` 只作为页面 Adapter。

收益：图谱 UI 边界更清楚，V2 迁移不会被 legacy 命名干扰。

### 7. Cody Shell 纯逻辑切片

优先级：中低。

文件范围：`web/app/src/components/cody/Cody.tsx`、`web/app/src/components/cody/codyRegistry.tsx`、`web/app/src/stores/useAdvisorStore.ts`。

问题：Cody shell 很大，混合 overlay 状态、动画几何、会话列表、Composer、页面动作桥接。但这里不能机械拆，因为历史 ADR 显示状态共置是为了避免动画与焦点 bug。

Deletion test：如果抽掉 Cody shell，复杂交互状态没有稳定归宿；但如果只抽纯函数，外部 Interface 不需要变化。

Deepening 方向：只抽 geometry、reducer、label hydration 等纯逻辑 Module；保留一个 Cody shell 外部 Interface。

收益：不破坏交互 Locality，同时让复杂状态可测试。

## 建议路线

第一轮建议选 `Unified Asset Policy / Asset Catalog`。它最贴近产品语义，也是跨 Market、Studio、Composer、Document、Diagram、Skill 的共同复杂度。一个好的第一切片是只统一「public/published/fork eligibility」查询策略，不动数据库结构，不改 UI，只把重复谓词拉到一个可测试 Module。

第二轮建议做 `Frontend API Transport / Domain Client`。它能快速降低前端认知负担，而且可以兼容式迁移，不需要一次改完所有页面。

第三轮建议做 `Document Truth / Writing Paradigm`。它会显著提升面试表达和领域语言一致性，但牵涉文档工作台、发布、proposal、revision，适合在资产策略之后做。
