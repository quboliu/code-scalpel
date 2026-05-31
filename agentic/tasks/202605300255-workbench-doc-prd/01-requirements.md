# 01 需求分析

## 文档信息

- Task ID: 202605300255-workbench-doc-prd
- 需求标题: Workbench Doc 跨项目创作工作台 PRD 与实施边界
- 日期: 2026-05-30
- 负责人: Codex
- 关联需求/工单: https://github.com/quboliu/code-scalpel/issues/30

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 已经具备多个分散能力：项目代码集（codeset）、项目 Space、Doc Collections、Diagram Sets、Tack Skills、Agent Sessions、Generation Runs。这些能力分别解决项目事实、文档资产、图表资产和 agent 执行，但缺少一个面向“跨项目文档创作”的统一工作台。

用户明确指出：`/doc-collections` 和 `/diagram-sets` 已经是跨项目资产管理入口，`/workbench/doc` 如果只做跨项目管理会重复并造成冲突。`/workbench/doc` 的核心价值应是跨项目生成与创作，而不是另一个文档列表页。

### 1.2 触发原因

`/workbench/doc` 目前只是占位页。经过 grill-me 逐项决策后，需要把产品定位、交互、路径、数据模型、skill 治理、API 和 MVP 阶段边界整理成正式 PRD 与任务档案，作为后续拆分实现的依据。

### 1.3 当前痛点

- `/workbench/doc` 没有真实功能。
- 文档创作、模板、参考文档、图表模板、项目事实来源之间没有统一工作流。
- 现有 `documents` 主要承担文章/参考资产，没有版本、proposal、创作计划和跨项目 provenance。
- 现有 `generation_runs` 强绑定单个项目，不适合直接承载跨项目创作。
- Tack Skills 缺少 namespace 治理，无法清晰区分 doc、common、code、draw、system 能力。
- Agent 执行过程和证据展示偏线性日志，不足以支撑“透明可审计”的创作工作台。

## 2. 目标与非目标

### 2.1 目标

- 明确 `/workbench/doc` 是 prompt-first 的跨项目创作工作台。
- 明确跨项目创作结果默认落到全局 Doc Collections 的系统 collection：`创作草稿` / `Creation Drafts` / `creation-drafts`。
- 明确项目来源是可选项；MVP 先支持手动选择 0..N 个项目，自动发现项目后置。
- 明确中间主画布默认使用 Live 模式，可基于现有 Space Markdown Live 模式重构。
- 明确 agent 修改必须通过 proposal pipeline，支持接受、拒绝、冲突检测、版本化和回滚。
- 明确文档模板是一步到位的一等版本化模型，MVP 先提供系统模板只读选择。
- 明确 doc 专用 skill 必须注册到 Tack，并通过 `skills.namespace` 治理。
- 明确 `/doc-creation` 是后端聚合 API 命名空间，区别于 `/documents` 资产 API。
- 明确 MVP 范围和后续阶段边界。

### 2.2 非目标

- 本任务不实现代码。
- MVP 不实现联网搜索真实工具。
- MVP 不实现自动发现项目。
- MVP 不实现发布到项目 Space。
- MVP 不实现 Doc 与 Draw 的跳转联动。
- MVP 不实现文档协作者 UI。
- MVP 不实现完整 `/document-templates` 管理页。
- MVP 不实现 `doc_creation_presets`。
- MVP 不新增完整通用 `agent_trace_events` execution graph。

## 3. 输入与输出

### 3.1 输入

- 用户输入: grill-me 对话中确认的 100 个左右产品、交互、架构和 MVP 决策。
- 系统输入: 当前仓库代码结构、现有 Workbench/Space/Doc Collections/Tack/Skill/Agent 实现。
- 依赖输入: `to-prd` skill 的 PRD 模板、AGENTS.md 工程纪律、GitHub Issues 议题跟踪约定。

### 3.2 输出

- 页面/接口输出: PRD 和任务文档，不直接产出页面或 API。
- 数据输出: 设计中的数据模型与 API 契约，不执行迁移。
- 日志/指标输出: 命令记录和验证说明。

## 4. 影响范围

### 4.1 涉及模块

- Workbench Doc 前端工作台。
- Doc Collections 文档资产体系。
- Document Templates 新模板体系。
- Doc Creation 后端聚合 API。
- Agent Skills / Tack / namespace 治理。
- Agent Sessions / Steps / Proposal / Revision。
- Space 和 Diagram Sets 的后续发布与联动能力。

### 4.2 涉及接口

- 未来新增 `/doc-creation/*` 聚合 API。
- 未来扩展 `/agent/skills` 的 namespace 字段与筛选能力。
- 未来新增 document template / revision / proposal / plan API。

### 4.3 涉及配置

- 无本次落地配置改动。
- 后续可能涉及 feature flag：Doc Creation、web search、auto apply、template management。

### 4.4 涉及数据/存储

后续实施会涉及 P 级数据模型扩展：

- `document_templates`
- `document_template_versions`
- `document_revisions`
- `document_change_proposals`
- `document_collaborators`
- `doc_creation_plans`
- `skills.namespace`
- `documents.current_revision_id`
- `documents.forked_from_document_id`
- `documents.forked_from_revision_id`
- 系统 collection `creation-drafts`

### 4.5 涉及部署/运维

- 本任务无部署。
- 后续实施需数据库迁移、回滚方案、种子数据和灰度开关。

## 5. 约束条件

- 技术约束: 需兼容现有 Next.js 前端、Go/Gin API、GORM 模型、PostgreSQL jsonb、现有 Agent/Skill 体系。
- 时间约束: 本任务只落 PRD，不进入实现。
- 兼容性约束: 不能破坏现有 `/doc-collections`、`/diagram-sets`、`/codesets/:id/space`、`/tack`。
- 安全/权限约束: 跨项目证据和 trace 必须受当前用户项目权限过滤；无权项目不能泄露存在性。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 一次性实现范围过大 | 工期不可控，验证困难 | 高 | 分阶段交付，MVP 只做 P0/P1/P2 最小闭环 |
| `documents` 语义膨胀 | 资产管理和创作运行时混杂 | 中 | 用 `/doc-creation` 聚合 API 和 revision/proposal/plan 模型隔离流程 |
| 跨项目权限泄露 | 安全事故 | 中 | 项目检索、证据读取、trace 展示全部按当前用户权限过滤 |
| Agent 自动写入破坏文档 | 数据丢失或信任下降 | 中 | 所有写入走 proposal -> apply -> revision，自动应用也只是自动接受 proposal |
| 模板与普通文档混淆 | 后续版本和 provenance 难维护 | 高 | 文档模板一步到位独立建模并版本化 |
| Skill namespace 治理不足 | Workbench Doc 调错能力或用户误用 | 中 | `skills.namespace` 一等字段，Tack 展示和过滤 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | PRD 完整落盘 | `prd.md` 覆盖问题、方案、用户故事、实施决策、测试决策、范围外事项 |
| AC-2 | 任务五件套落盘 | `01` 至 `05` 和 `commands.md` 创建完成 |
| AC-3 | MVP 边界明确 | 文档明确包含/不包含项，避免后续实现范围漂移 |
| AC-4 | P 级风险说明 | 数据库、权限、公共 API 变更有风险、回滚、灰度和监控建议 |
| AC-5 | Issue 发布 | 如 `gh` 可用，创建 GitHub Issue 并打 `ready-for-agent`；不可用则记录阻塞 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已同意停止 grill 并整理正式文档。
- 是否存在阻塞: 暂无；GitHub Issue 已发布。
