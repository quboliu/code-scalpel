# 01-requirements.md

## 任务背景

Issue #30 的 Workbench Doc PRD 已完成首轮标准闭环；用户要求继续完成后置能力，且要求自动迭代直到完成，中途如有困难或不确定点与 Claude/子代理商量，最终完成后也需要 Claude/子代理 review 验收。

## 任务目标

本轮需要补齐六项后置能力：

1. 自动发现项目。
2. 联网搜索和外部网页快照校验。
3. 评论线程。
4. 完整 `agent_trace_events` execution graph。
5. 完整 `/document-templates` 管理页。
6. 语义级 DLP / LLM 脱敏。

## 非目标

- 不改变既有 Workbench Doc 已闭环能力的行为契约。
- 不以“无 API key”作为跳过联网搜索能力的理由；如外部 search provider 未配置，必须提供清晰的 unavailable 状态和可验证的 URL snapshot 路径。
- 不把规则化 sanitizer 冒充为语义级 DLP；需要增加 LLM/agent runner 可接入边界和可审计结果。

## 影响范围

- 数据模型与 AutoMigrate。
- Doc Creation 聚合 API。
- Agent trace/session 模型和运行链路。
- Workbench Doc UI。
- 新 `/document-templates` 管理页。
- smoke 与单元测试。

## 风险级别

本轮为 P 级：涉及数据库结构、公共 API、外部联网、审计追踪和敏感内容处理。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 自动发现项目 | plan 可基于目标返回候选项目、理由与置信度，并能写入 plan/source。 |
| AC-2 | 联网搜索与网页快照 | 可执行 web search 或返回 provider unavailable；可抓取 URL snapshot，记录 hash、status、content excerpt，并进入 evidence。 |
| AC-3 | 评论线程 | 文档支持 thread/comment/reply/resolve，权限遵循 collaborator role。 |
| AC-4 | Trace graph | proposal/session trace 返回结构化 events、edges、tool calls、namespace、duration 与 evidence 关联。 |
| AC-5 | 模板管理页 | `/document-templates` 支持 list/create/edit/new version/archive，私有模板可管理，system 模板只读。 |
| AC-6 | 语义级 DLP | 文档转模板或显式请求可执行 LLM/agent 脱敏，输出审计报告、风险项和 sanitized markdown；provider 不可用时状态明确。 |
| AC-7 | Claude 复核 | 实施前有子代理方案复核，最终有独立 review 子代理验收记录。 |
| AC-8 | 验证闭环 | Go、前端类型、Docker/smoke 与专项 smoke 均通过，并记录到 04/commands。 |
