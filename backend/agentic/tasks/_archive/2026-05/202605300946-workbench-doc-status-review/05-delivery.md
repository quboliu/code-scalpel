# 05 交付总结与闭环

- Task ID: 202605300946-workbench-doc-status-review
- 日期: 2026-05-30
- 任务类型: 纯排查分析，无业务代码改动

## 任务目标

根据 `agentic/tasks/202605300255-workbench-doc-prd` 排查 Workbench Doc 当前实现状态，明确已完成能力、剩余缺口，并复原 grill-me 后沉淀的最终决策与依据。

## 排查结论

当前实现已经从 PRD 占位推进到可用 MVP 闭环：已有 `/workbench/doc` 三栏创作 UI、`/doc-creation` 草稿主 API、`creation-drafts` 草稿集合、Doc Creation 数据模型、系统文档模板、plan/proposal/revision 链路、confirm/auto 模式、项目来源与模板来源持久化、proposal 证据面板、历史版本恢复与 fork、Tack skill namespace 展示与过滤。剩余未完成项主要是 PRD 中明确后置或仍为 stub 的能力：真实 agent 生成与工具调用、Markdown AST patch 与精确 section 替换、自动项目发现、联网搜索与引用校验、完整 trace events / 跨 namespace 调用链、发布到 Space、Doc/Draw 双向联动、文档协作者 UI 与权限、模板管理页、preset、同源文档泛化为模板、完整 citation chip/证据卡、协同编辑。

## 已实现能力摘要

- 后端地基: `internal/models/doc_creation.go` 已定义 `document_templates`、`document_template_versions`、`document_revisions`、`document_change_proposals`、`document_collaborators`、`doc_creation_plans`；`internal/models/document.go` 已扩展 `current_revision_id` 与 fork 来源字段。
- Routes: `pkg/api/doccreation` 已注册 `/doc-creation/drafts` 主路径，并保留 `/doc-creation/documents` 兼容别名；覆盖草稿、plan、proposal、revision、recover、fork、templates。
- 草稿落点: `pkg/api/doccreation/service.go` 已确保每个用户的 `creation-drafts` / `创作草稿` collection，并把新草稿和 revision 写入该集合。
- 前端: `/workbench/doc` 已是三栏创作页，接入草稿列表/创建/保存、plan JSON、confirm/auto、项目来源、文档模板、图表模板、proposal 预览/接受/拒绝、revision 恢复/fork、证据与过程面板。
- 模板: `internal/bootstrap/seed_doc_templates.go` 已 seed 两个系统模板：技术设计文档、项目导读文档。
- Skill 治理: `skills.namespace` 已成为模型字段；seed 支持 `doc/common/code/draw/system`；Tack Skills/Workflows 已展示 namespace badge 和过滤；`doc_creation_agent`、`doc_change_proposer` 已作为 doc namespace system skills seed。
- 验证资产: 后续任务文档记录多轮 Go 测试、窄范围 TypeScript、Puppeteer 冒烟和 `scripts/doccreation-drafts-smoke.sh` 独立栈冒烟；本次排查未重新执行验证。

## 剩余缺口摘要

- 生成本体仍是 deterministic MVP stub，不是真实 agent 根据项目事实、工具调用和证据生成正文。
- Proposal patch 目前偏 preview/replace 级别，未达到 PRD 的 Markdown AST 主定位、文本 diff 兜底和精确 section patch 语义。
- Trace 仍是 proposal 元数据和 evidence refs 展示，未实现完整 `agent_trace_events` execution graph、跨 namespace 调用链、真实 tool summary。
- Citation 仍是 evidence refs 摘要，不是正文级 citation chip、证据卡和可移植脚注/链接引用体系。
- 自动发现项目、联网搜索、外部网页快照摘要与引用校验均未实现。
- 发布到 `/codesets/:id/space`、同一文档发布到多个项目 Space、Doc/Draw 跳转编辑与返回 proposal 未实现。
- 文档协作者模型已预留，但协作者 UI、邀请、评论线程、实时协同和 role 权限尚未实现。
- 完整文档模板管理页、从成功文档泛化模板、敏感内容移除流程未实现。
- `doc_creation_presets` 未实现，仅 PRD 预留。
- 回归风险: 当前实现有多轮任务验证记录，但本次只读排查未重新跑测试、构建或浏览器冒烟。

## Grill-me 决策复原

我不依赖对当时对话的主观记忆；最终决策已沉淀在 PRD 和后续任务档案中。核心决策是：`/workbench/doc` 是 prompt-first 跨项目创作工作台，不是资产管理页；`/doc-collections` 继续管文档资产，`/diagram-sets` 继续管图表资产，Space 作为后续发布目标；跨项目主稿默认落全局 `documents` 的 `creation-drafts` collection；agent 写入必须通过 proposal pipeline 和 revision；模板是一等版本化模型；Doc skill 通过 namespace 治理；MVP 只做创作闭环，联网搜索、自动发现项目、Draw 联动、Space 发布、协同编辑、模板管理页和 preset 后置。依据是避免入口职责重复、避免跨项目主稿强行绑定单一 codeset、降低 agent 自动覆盖文档的信任风险，并为后续模板、trace、权限和发布能力保留稳定数据边界。

## 验证结果

本次未执行测试、构建、lint 或浏览器冒烟，只做文档与代码静态排查。历史任务中已有验证记录，但当前工作区状态仍需在继续开发前按目标能力重新验证。

## 闭环结论

本次排查已闭环：Workbench Doc 已具备 MVP 级创作草稿与 proposal/revision 闭环，但离 PRD 的“真实跨项目 agent 创作工作台”仍差真实 agent、证据检索、精确 patch、完整 trace/citation、发布/联动/协作/模板管理/preset 等后续能力。建议下一步按剩余缺口拆成独立 issue，而不是继续在单个 PRD issue 内滚动追加。
