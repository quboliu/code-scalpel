# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取本次显式调用的 skill 流程 | 成功 |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Depth / Seam 等架构词表 | 成功 |
| 3 | `git status --short --branch && date +%Y%m%d%H%M` | 确认当前分支、工作区状态和 task-id 时间前缀 | 当前在 `main`，跟踪 `origin/main`；时间前缀为 `202606072246` |
| 4 | `sed -n '1,240p' CONTEXT.md` | 读取领域词表 | 成功，确认 Document / Plan / Proposal / Revision / Composer / 资产模型 / Agent Harness 等 canonical 词 |
| 5 | `sed -n '1,220p' GOAL.md` | 对齐项目目标文档 | 成功，确认三条主线：架构解读、评估建议、新项目生成 |
| 6 | `sed -n '1,240p' docs/adr/0013-unified-asset-ownership-visibility-fork.md` | 读取统一资产模型 ADR | 成功 |
| 7 | `sed -n '1,220p' docs/adr/0014-diagram-paradigm-and-engine-skill.md` | 读取图范式与引擎 Skill ADR | 成功 |
| 8 | `sed -n '1,260p' docs/adr/0015-composer-mention-and-slash-command.md && sed -n '1,260p' docs/adr/0016-unified-agent-harness.md` | 读取 Composer 与统一 Agent Harness ADR | 成功 |
| 9 | `rg -n "resolveReferences|resolveReferenceContext|mergeReferencesIntoPlanReq|loadCommandSkillPrompt|resolveOneReference|ContextResolver" pkg/api/drawchat pkg/agent pkg/api/doccreation pkg/agent/tools/drawtools` | 搜索 `@` 引用和 `/` 命令水合重复点 | 成功，确认 drawchat / agent / doccreation 多处重复 |
| 10 | `rg -n "ListAssets|ListOwnedForStudio|publicScopeWhere|visibleScopeWhere|ListPublicDocuments|Publish|Unpublish|published_revision_id|published_version_no|visibility" pkg/api/market pkg/api/studio pkg/api/diagramset pkg/api/doccollection` | 搜索资产可见性、发布、Market、Studio 聚合规则 | 成功，确认 public/published/visibility 规则按资产类型散落 |
| 11 | `rg -n "func \\(s \\*Service\\) (CreateDocument|UpdateDocument|CreatePlan|GeneratePlan|ApplyProposal|ForkDraftFromRevision|RestoreDraftToRevision|PublishDraftToSpace|RunExtraction|CreateFromSpaceFile|ForkDocument)|ensureCurrentDocumentRevision|applyPendingProposalWithTx" pkg/api/doccreation pkg/api/doccollection` | 搜索 Document 生命周期和 Revision 工作流入口 | 成功，确认 doccreation / doccollection 两套入口各自持有生命周期规则 |
| 12 | `rg -n "SupportedEngines|EngineCheatsheet|ValidateSource|allowedDiagramEngine|RENDERABLE_ENGINES|ENGINE_REGISTRY|ThumbnailSupportedEngines|RegisteredEngineId" pkg web/app/src` | 搜索 Diagram Engine 能力矩阵分散点 | 成功，确认前后端存在多处 engine 支持矩阵 |
| 13 | `rg -n "options\\[|RunDrawChat|RunQA|RunFreeForm|skill_prompt|skill_mode|surface|entity_id|conversation_id|allowed_tools|max_steps|tool whitelist|tool_whitelist" pkg/agent pkg/api/drawchat pkg/api/router.go pkg/api/advisor pkg/api/qa pkg/api/agent` | 搜索 Agent Harness turn policy 的字符串 options 使用 | 部分成功；`pkg/api/qa` 不存在导致 `rg` 返回错误，同时输出了其他路径命中，失败原因已记录 |
| 14 | `rg -n "qaStream|explainStream|advisor\\.stream|agent\\.stream|publicStream|ReadableStream|EventSource|data:|AbortController|reader.read|TextDecoder" web/app/src/lib web/app/src/app web/app/src/stores web/app/src/components \| head -n 200` | 搜索前端事件流解析重复点，作为非首批候选参考 | 成功 |
| 15 | `rg -n "buildFileTree|KGNode|KGEdge|_legacy/lib/types|_v2/lib/types|GraphRenderer|useGraphState|worldLayout|graph-db" 'web/app/src/app/(dashboard)/codesets/[id]/graph' web/app/src/components/kg-graph 'web/app/src/app/(dashboard)/graph-db' web/app/src/__tests__` | 搜索知识图谱前端模型重复与 `_legacy` 依赖 | 成功 |
| 16 | `diff -q 'web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/lib/buildFileTree.ts' 'web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/lib/buildFileTree.ts'; true` | 对比 V2 / Legacy 文件树推导是否完全重复 | 无输出，确认两个文件当前内容一致 |
| 17 | `mkdir -p agentic/tasks/202606072246-improve-codebase-architecture` | 创建本次只读分析任务目录 | 成功 |
| 18 | `apply_patch` | 新增本次架构候选交付文档和命令记录 | 成功 |
| 19 | `git diff --check` | 检查 Markdown 空白格式问题 | 成功，无空白格式错误 |
| 20 | `sed -n '1,260p' agentic/tasks/202606072246-improve-codebase-architecture/05-delivery.md` | 复读本次候选交付文档 | 成功 |
| 21 | `sed -n '1,220p' agentic/tasks/202606072246-improve-codebase-architecture/commands.md` | 复读命令记录 | 成功 |
| 22 | `git status --short --branch` | 查看工作区状态 | 当前在 `main`，仅本次任务目录未跟踪 |
