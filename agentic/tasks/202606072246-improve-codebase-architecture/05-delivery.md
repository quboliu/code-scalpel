# 05 交付总结与闭环

本次任务目标是继续使用 `improve-codebase-architecture` skill，把上一轮 Explore 结果与 `GOAL.md` 的产品目标、`CONTEXT.md` 领域词表、ADR 0013/0014/0015/0016 对齐，收敛出首批值得深入的 Module deepening 候选。范围是只读架构分析，不修改业务代码，不提出具体 Interface 草案。

## 关键判断

`GOAL.md` 将 CodeScalpel 的目标收束为三条主线：代码仓库的架构解读、代码仓库的评估与建议、新代码项目生成。对应到现有代码，首批重构不应追求表面整洁，而应优先处理会持续拖累这三条主线的 Shallow Module：调用方需要知道太多 Implementation 细节，规则散落在多个入口，测试只能覆盖局部 helper，难以验证完整领域语义。

## 候选 1：Composer Context Resolution Module

**Files**

- `pkg/api/drawchat/references.go`
- `pkg/agent/references.go`
- `pkg/api/doccreation/references.go`
- `pkg/agent/tools/drawtools/context_resolver.go`
- `web/app/src/components/composer/types.ts`
- `web/app/src/components/cody/codyRegistry.tsx`
- `web/app/src/app/(dashboard)/workbench/draw/components/chat/drawRegistry.tsx`
- `web/app/src/components/doc-workbench/docRegistry.tsx`

**Problem**

ADR 0015 已经把 Composer、`@` 引用、`/` 命令定义为全站统一机制，但后端水合仍分散在 drawchat、agent、doccreation 等多条 Implementation 中。`pkg/agent/references.go` 的注释也说明它在镜像 drawchat 的分类水合、预算截断和 `loadCommandSkillPrompt`。当前 Module 偏 Shallow：各调用方必须知道 `kind/id` 解释、owner-scoped 规则、system/public 规则、inline/handle 区分、预算截断、命令 skill prompt 注入等 Interface 事实。

**Solution**

深化一个 Composer Context Resolution Module，集中 `@` 引用和 `/` 命令进入一轮 agent 对话之前的解析、水合、预算和可见性规则。draw、Cody/code-agent、Doc Workbench 只保留 surface Adapter，把统一结果映射到各自运行时。

**Benefits**

Locality 会集中到一个 `@`/`/` 语义位置；新增 `@` kind、调整 Fork-first 规则、改变 codeset 句柄策略时不用逐 surface 找差异。Leverage 覆盖所有对话入口，测试可以以 Interface 为测试面，做 owner/private/public/system、inline/handle、预算截断、命令 prompt 的矩阵。Deletion test：如果删除现有任意 resolver，复杂度不会消失，只会被复制进其他入口；因此这个 Module 值得深化。

## 候选 2：Asset Policy / Catalog Module

**Files**

- `pkg/api/market/service.go`
- `pkg/api/studio/service.go`
- `pkg/api/diagramset/service.go`
- `pkg/api/diagramset/publish_service.go`
- `pkg/api/doccollection/service.go`
- `pkg/api/doccollection/publish_service.go`
- `internal/models/diagram_set.go`
- `internal/models/document.go`

**Problem**

ADR 0013 和 `CONTEXT.md` 已经明确统一资产模型、Bucket、资产模块、Market、Fork/Reference 双轨。但现状里 public/private/published/owner-visible/forkability 仍按资产类型散落：DiagramSet 使用 `published_version_no` 和 `source_kind`，Document 使用 `published_revision_id`，Codeset 使用 `visibility=public`，Skill 和 DiagramTemplate 又有 `public/system` 变体。`pkg/api/studio` 仍以旧 Studio 语义聚合资产，也增加术语漂移。当前 Interface 过宽：Market、资产模块、Fork、Composer 候选都需要知道每类资产的存储差异。

**Solution**

深化 Asset Policy / Catalog Module，让它拥有可见性、发布快照、owner-visible、public-visible、forkability、catalog row projection 等规则。各资产类型只作为 Adapter 提供自己的存储读取和快照细节。

**Benefits**

Locality 会把资产可见性和发布规则集中起来，减少 Market、资产模块、Fork、Composer 候选之间的漂移。Leverage 体现在所有资产类型共享同一套语义判断。测试可以覆盖“同一资产状态在 Market、我的资产、详情读取、Fork、Composer 候选中的表现一致”。Deletion test：删除 Market 内的每类查询 helper 并不会删除规则复杂度，只会让规则散回更多调用方。

## 候选 3：Document Lifecycle / Revision Workflow Module

**Files**

- `pkg/api/doccreation/service.go`
- `pkg/api/doccreation/references.go`
- `pkg/api/doccollection/service.go`
- `pkg/api/doccollection/publish_service.go`
- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`

**Problem**

`CONTEXT.md` 已经把 Document、Plan、Proposal、Revision 定为文档创作核心语言。但当前 Document 生命周期被 doccreation 与 doccollection 两套入口分别持有：doccreation 创建和更新 Document 时会形成 Revision，Plan 生成 Proposal 后再应用成 Revision；doccollection 也能创建、更新、从 Space 提升、Fork、跑抽取和 Publish，但 Revision 语义需要 publish 时补偿。调用方需要知道自己走哪条 Implementation 才能推断 `current_revision_id`、`published_revision_id`、手工编辑、Proposal 应用、Export to Space 的行为。

**Solution**

深化 Document Lifecycle / Revision Workflow Module，集中 Document 创建、更新、Revision 产生、Proposal 应用、Publish/Unpublish、Fork、recover、Export to Space 与 Space 写回的领域规则。现有 doccreation 和 doccollection 入口保留为 Adapter：一个偏创作动作，一个偏资产管理，但不再各自持有生命周期规则。

**Benefits**

Locality 会集中 Document 的不变量，尤其是 markdown 真源、Revision 链、发布快照、Space 血缘。Leverage 覆盖 Doc Workbench、文档视图、文档范式蒸馏、Market Fork。测试可直接围绕 Document 生命周期 Interface 验证“任意入口创建/更新/发布/恢复后的 Revision 与快照状态一致”。Deletion test：删除某个入口中的 lifecycle helper 后，规则会在另一个入口重新出现，说明需要更深 Module。

## 候选 4：Diagram Engine Capability Module

**Files**

- `pkg/agent/tools/drawtools/prompts.go`
- `pkg/api/drawchat/validate.go`
- `pkg/api/drawchat/service.go`
- `pkg/diagramsets/thumbnail.go`
- `pkg/api/doccreation/service.go`
- `pkg/api/diagramparadigm/distill.go`
- `web/app/src/app/(dashboard)/workbench/draw/lib/engines/registry.ts`
- `web/app/src/components/market/MarketQuickLook.tsx`
- `web/app/src/app/(dashboard)/workbench/draw/components/library/DiagramCard.tsx`
- `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`

**Problem**

ADR 0014 明确图范式是 engine-bound，引擎 Skill 是图独有的机械层。但现状引擎词表、可渲染判断、校验、缩略图支持、hardcoded cheatsheet、默认源码和 doccreation 中的图块 engine 校验散在前后端多处。新增或调整一个引擎时，调用方必须知道很多 Implementation 事实，Interface 过浅。

**Solution**

深化 Diagram Engine Capability Module，集中表达引擎 id、可渲染性、源码校验、缩略图能力、默认源码、hardcoded cheatsheet fallback、Engine Skill 读取、Diagram Paradigm engine 一致性等规则。Draw 前端、Draw agent、缩略图、文档图块、图范式蒸馏各自成为 Adapter。

**Benefits**

Locality 会集中到“引擎能力”这个领域概念上，避免引擎支持矩阵在前后端漂移。Leverage 覆盖裸画图、图范式、Market 快速预览、文档内嵌图和缩略图。测试可以按 engine matrix 验证 validation/renderability/thumbnail/cheatsheet/paradigm compatibility。Deletion test：删除某个 `RENDERABLE_ENGINES` 或 `SupportedEngines` 现在不会降低复杂度，只会让同一矩阵在别处继续存在。

## 候选 5：Knowledge Graph Presentation Model Module

**Files**

- `web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/lib/types.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/lib/types.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/lib/buildFileTree.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/lib/buildFileTree.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/lib/worldLayout.ts`
- `web/app/src/components/kg-graph/GraphRenderer.tsx`
- `web/app/src/components/kg-graph/useGraphState.ts`
- `web/app/src/__tests__/lib/graph-types.test.ts`
- `web/app/src/__tests__/lib/world-layout.test.ts`

**Problem**

`GOAL.md` 把知识图谱可视化和地图式稳定观察作为产品核心目标。现状 V2/Legacy 物理隔离有合理性，但 KGNode/KGEdge、类型样式、文件树推导、世界布局、LOD 测试仍绑定 `_legacy` 路径，V2 也复制了部分模型。共享渲染实现反而 import `_legacy/lib/types` 和 `_legacy/lib/worldLayout`。这让测试锁在旧 Implementation 上，而不是锁住知识图谱呈现模型的 Interface。

**Solution**

深化 Knowledge Graph Presentation Model Module，集中 KGNode/KGEdge、node/edge style、文件路径与文件树推导、package/layer/group 派生、world layout、LOD policy。Legacy G6 和 V2 React Flow 保留为 rendering Adapter。

**Benefits**

Locality 会把知识图谱“如何被稳定理解和呈现”的规则集中起来。Leverage 同时覆盖旧图和 V2 图，也让未来地图式布局继续演进而不被某个 rendering Implementation 绑死。测试可以迁移到模型 Interface，rendering Adapter 只测映射。Deletion test：删除 `_legacy/lib/types.ts` 或 `_v2/lib/types.ts` 之一，复杂度不会消失，只会迫使另一边再复制。

## 候选 6：Agent Harness Surface Turn Module

**Files**

- `pkg/agent/engine.go`
- `pkg/agent/loop.go`
- `pkg/agent/system_prompt.go`
- `pkg/api/drawchat/service_unified.go`
- `pkg/api/router.go`
- `pkg/api/advisor/handler.go`

**Problem**

ADR 0016 的统一 Agent Harness 主体已经收口，但每个 surface 仍通过 `options map[string]string` 传递 `surface`、`user_id`、`entity_id`、`conversation_id`、`skill_mode`、`skill_prompt`、`skill_allowed_tools`、`max_steps` 等 turn policy。`loop.go` 再用字符串 key 读取这些事实。这个 Interface 偏 Shallow：调用方和循环 Implementation 之间靠字符串约定共享太多规则。

**Solution**

深化 Agent Harness Surface Turn Module，把 surface identity、Conversation scope、actor context、tool scope、Skill prompt、step budget、event vocabulary 等一轮对话策略集中表达。现有 `RunDrawChat`、`RunQA`、Cody、Ask 入口作为 Adapter，把自己的输入映射成同一个 turn model。不要重写统一循环，也不要重开 ADR 0016；这是对已收口 harness 的局部加深。

**Benefits**

Locality 会集中 Agent turn policy，减少字符串 key 漂移。Leverage 覆盖 Draw、QA、Ask、Cody 和后续新 surface。测试可以从“检查 options 某个 key”升级为“给定 surface 输入，turn model 是否携带正确 memory scope、tool scope 和 prompt source”。Deletion test：删除某个 `RunDrawChat`/`RunQA` 中的 options 拼装不会删除复杂度，只会迫使 handler 或 loop 重新知道这些字符串。

## 结论

首批优先级建议如下：

1. **Composer Context Resolution Module**：最贴近 ADR 0015 和 `@`/`/` 统一入口，重复 Implementation 明显，能直接提升后续 Agent 取证和范式消费质量。
2. **Asset Policy / Catalog Module**：最贴近 ADR 0013，影响 Market、我的资产、Fork/Reference、Composer 候选，是 2.0 资产演进的底座。
3. **Document Lifecycle / Revision Workflow Module**：直接服务 `GOAL.md` 中的文档、报告、范式提取与复用，风险较高但产品收益大。
4. **Diagram Engine Capability Module**：服务图范式和引擎 Skill，适合在图范式继续扩展前处理。
5. **Knowledge Graph Presentation Model Module**：服务核心图谱体验，前端重构范围相对可控。
6. **Agent Harness Surface Turn Module**：适合作为 Agent Harness 稳定化重构，不应重开 ADR 0016，只做局部 Depth 提升。

本次只读分析已完成。下一步应进入 skill 的 grilling loop：用户选择一个候选后，再围绕约束、依赖、Seam 位置、Adapter 形态、测试保留面继续追问和设计。
