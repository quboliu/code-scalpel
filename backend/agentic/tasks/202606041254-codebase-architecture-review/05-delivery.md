# 交付总结：项目全局架构认知与重构候选

本任务目标是帮助用户建立 Code Scalpel 前后端的完整项目认知，以便面对面试追问，并依据 `CONTEXT.md` 与既有 ADR 找出值得进一步 deepening 的架构机会。本任务属于纯代码阅读与架构分析，不改业务代码；按仓库流程落盘交付摘要、命令记录，并补充主产物 `architecture-map.md`。

主产物：`agentic/tasks/202606041254-codebase-architecture-review/architecture-map.md`。这份文档是可直接用于面试复盘和下一轮重构选题的架构认知图，包含产品主线、后端主线、worker/知识图谱主线、统一 Agent Harness、前端主线、资产语义、面试拷打速答和 deepening backlog。

结论：Code Scalpel 的核心不是普通代码浏览器，而是「代码集 + 知识图谱 + 空间资产 + 统一 Agent Harness + 文档/图范式工作台」的产品组合。后端主体是 Go/Gin + GORM + PostgreSQL/Neo4j/Redis/MinIO，前端主体是 Next.js + React Query/Zustand + Composer + 多工作台。当前已有几个较深的 Module：`pkg/agent` 的 Engine / ToolRegistry / ProviderRegistry / ConversationStore / contextmanager、`pkg/worker` 的 Analyzer/Worker seam、`pkg/api/space` 的 CAS 与 Document promoter seam。主要重构机会集中在更浅的跨域组合层：启动与运行时组装、资产可见性/发布/ fork 策略、文档真相源语义、前端 API transport/SSE、Composer 引用解析，以及图谱 UI legacy 依赖。

## 面试认知地图

1. 产品主线：用户上传或绑定 Codeset，worker 分析源码写入 Neo4j，API 提供文件、图谱、QA、Agent、Space、Document、Diagram、Market 等能力；前端在 codesets、workbench、studio、market 等页面组合这些能力。
2. 数据主线：PostgreSQL 保存用户、项目、任务、文档、图集、范式、会话、消息、空间文件、发布快照等业务状态；Neo4j 保存代码知识图谱；MinIO 保存源代码包与空间 CAS blob；Redis/内存队列承载部分异步状态。
3. Agent 主线：`pkg/api/router.go` 组装 ProviderRegistry、ToolRegistry、ConversationStore 与 contextmanager，`pkg/agent.Engine` 对外暴露 Skill、Ask、QA、Advisor、DrawChat 等运行入口，底层统一进入 agent loop 与消息存储。
4. 前端主线：`web/app/src/lib/api.ts` 是当前统一 API facade；共享 Composer 提供 `@` 引用与 `/` 命令；Cody、Doc、Draw、Code Agent 各 surface 注入自己的 registry。
5. 资产主线：Document、DiagramSet、Skill、DiagramTemplate、Codeset 等在 Market / Studio / Bucket 语义里逐步统一，但当前每类资产仍保留自己的 visibility、published snapshot、fork/reference 规则。

## Deepening 候选

1. Runtime Assembly / Bootstrap Orchestrator
   - 文件：`cmd/server/main.go`、`pkg/api/router.go`、`internal/bootstrap/*`、`pkg/agent/tools/*`
   - 问题：启动入口和 router 同时知道 schema 迁移顺序、seed 顺序、LLM provider 注册、tool 注册、surface route 注册、后台任务启动。这个 Module 的 Interface 看起来只是「启动服务器」，但 Implementation 暴露了太多变化原因。
   - 方向：把 schema/bootstrap、基础设施客户端、Agent runtime 组装、surface route 装配拆成更深的内部 Module；composition root 保留高层顺序。
   - 收益：提升 Locality，降低每次加 provider/tool/surface 时改大文件的风险；也让启动路径更容易做窄测试。

2. Unified Asset Policy / Asset Catalog
   - 文件：`pkg/api/market/service.go`、`pkg/api/studio/service.go`、`pkg/api/diagramset/service.go`、`pkg/api/doccollection/service.go`、`pkg/api/diagramparadigm/service.go`、`pkg/api/label/service.go`
   - 问题：public/private/system、published_revision_id、published_version_no、source_kind=builtin、fork/reference 等策略散落在各类型 service。Market 和 Studio 是跨类型聚合，但真正的策略并没有被它们隐藏。
   - 方向：形成一个深的资产策略/目录 Module，集中表达可见性窗口、发布快照投影、fork 资格、label 归属和跨类型 listing。
   - 收益：与 ADR 0013 的 Phase 3 更一致；Bucket / My Assets / Market / Composer candidates 可复用同一套策略，减少语义漂移。

3. Document Truth / Writing Paradigm 语义收敛
   - 文件：`internal/models/document.go`、`internal/models/doc_creation.go`、`pkg/api/doccollection/service.go`、`pkg/api/doccreation/service.go`、`web/app/src/components/doc-collection/*`、`web/app/src/lib/api.ts`
   - 问题：`CONTEXT.md` 已规定 `Document.markdown` 是真相源、Document Template 应理解为 writing paradigm；但模型注释与部分命名仍保留 Plate JSON / template 旧语义。调用者需要知道 markdown、content JSON、draft/document、template/paradigm 的历史差异。
   - 方向：围绕 markdown-first invariant 加深 Document Module，把 JSONB content 和旧别名隔离为 legacy adapter，并逐步统一 DTO/注释/测试语言。
   - 收益：面试表达更清楚；发布、revision、proposal、fork、promote 的核心 invariant 可以一次讲清、一次测试。

4. Frontend API Transport / Domain Client
   - 文件：`web/app/src/lib/api.ts`、`web/app/src/hooks/*`、`web/app/src/stores/*`、各 workbench 与 registry
   - 问题：`api.ts` 同时承担 DTO、auth/base URL、错误处理、endpoint 构造、SSE parsing、所有领域 client。多个 stream reader 重复维护，调用方需要知道过多底层协议细节。
   - 方向：抽出深的 transport/stream Module，再按 codeset、space、document、diagram、agent、composer 等领域切分 client；保留兼容 facade 逐步迁移。
   - 收益：SSE、auth、错误处理和 mock seam 集中；每个页面依赖更窄，测试更容易。

5. Composer Reference Resolver
   - 文件：`web/app/src/components/cody/codyRegistry.tsx`、`web/app/src/components/doc-workbench/docRegistry.tsx`、`web/app/src/app/(dashboard)/workbench/draw/components/chat/drawRegistry.tsx`、`web/app/src/app/(dashboard)/codesets/[id]/agent/codeRegistry.tsx`、`pkg/agent/references*.go`、`pkg/api/doccreation/references*.go`
   - 问题：Composer UI 本身已经是较深 Module，但不同 surface 的候选 fetch、label hydration、owner/public/builtin 判定仍重复。后端也有多处 reference merge / hydrate 逻辑。
   - 方向：建立引用解析 Module，统一 `@` kind 的候选、校验、hydrate、fallback 语义；surface registry 只声明允许的 kind 和命令。
   - 收益：符合 ADR 0015；fork-first、owner scope、codeset handle、inline diagram/document context 的规则更集中。

6. Graph UI Legacy Module 整理
   - 文件：`web/app/src/components/kg-graph/*`、`web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/*`、`web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/*`
   - 问题：`kg-graph` 仍直接 import `_legacy/lib` 的类型和布局规则；`_v2` 又明确隔离 legacy。这使「legacy 是否仍是现役依赖」在认知上不清楚。
   - 方向：把共享图谱类型、样式、layout 规则提升为正式 graph visualization Module，让 `_legacy` 只保留页面级 adapter。
   - 收益：降低图谱 UI 演进时的认知摩擦，也方便讲清 G6 legacy 与 V2 renderer 的边界。

7. Cody Shell 纯逻辑切片
   - 文件：`web/app/src/components/cody/Cody.tsx`、`web/app/src/components/cody/codyRegistry.tsx`、`web/app/src/stores/useAdvisorStore.ts`
   - 问题：Cody shell 体量大，混合了 overlay 状态、动画几何、会话列表、Composer、页面动作桥接。但 ADR 0009 显示部分状态共置是为了避免动画与焦点 bug，不能机械拆分。
   - 方向：只抽出纯 reducer / geometry / label hydration 等稳定逻辑；保留一个外部 Cody shell Interface。
   - 收益：保留现有交互 Locality，同时让复杂状态有可测试的 Implementation。

## 验证与闭环

本轮未修改业务代码，未运行构建或单元测试。验证方式为：读取 `CONTEXT.md` 与 ADR 0013/0014/0015/0016，扫描后端入口、API 组装、Agent、Worker、资产 service、模型定义、前端路由、Composer registry 与 API facade，并记录关键命令。候选均已映射到具体文件与现有领域决策，可作为下一轮详细设计或 issue 拆分输入。最终闭环产物是 `architecture-map.md` + 本交付摘要 + `commands.md`。
