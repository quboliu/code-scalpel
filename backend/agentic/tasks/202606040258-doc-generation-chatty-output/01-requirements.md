# 01 需求分析

## 文档信息

- Task ID: 202606040258-doc-generation-chatty-output
- 需求标题: 修复 Doc Workbench 生成内容混入对话式前缀
- 日期: 2026-06-04
- 负责人: Codex
- 关联需求/工单: 用户截图与现场 URL `/workbench/doc?doc=e78f3ed8-1753-4c5d-9176-0ad6e8b27520`

## 1. 需求背景

### 1.1 业务背景

Doc Workbench 的主闭环是用户输入 Plan，AI 生成 Proposal，用户在 Live Preview / Diff 中审查并接受，最终写入 Document 的 markdown 真源。

### 1.2 触发原因

用户在“继续润色一下这篇文档”后，生成结果顶部出现“好的，遵照您的指示。作为 Code Scalpel 智能分析引擎的报告生成器...”这类助手对话开场白，并随 Proposal 进入 Live Preview。

### 1.3 当前痛点

- 生成内容不是可直接使用的最终 Document，而是夹带聊天回复包装。
- 用户接受 Proposal 后，污染内容会进入 Document markdown 真源和 Revision。
- 该问题破坏 Doc Workbench “文档主角 + AI 只产可审查修改”的产品契约。

## 2. 目标与非目标

### 2.1 目标

- 找到对话式前缀进入 Proposal / Document 的真实原因。
- 在正确 seam 增加回归测试，覆盖“agent 返回 chatty preamble 时最终 Proposal 不含该前缀”。
- 做最小后端修复，确保整文生成/继续润色只保留最终 markdown/report 内容。
- 强化 `doc_creation_agent` 的输出契约，降低模型再次输出聊天包装的概率。

### 2.2 非目标

- 不重构统一 Agent Harness 或 Doc Workbench 前端对话组件。
- 不改 Document / Proposal 数据表 schema。
- 不负责部署现场 `192.168.67.3:3000`，除非当前 worktree 能安全接入部署链路。
- 不清理历史已经被污染的 Document 内容。

## 3. 用户故事（User Stories）

1. 作为 Doc Workbench 用户，我希望“继续润色”生成的是最终 markdown 文档，以便我可以直接审查并接受。
2. 作为 Doc Workbench 用户，我希望生成内容不包含“好的/以下是/我将...”等聊天包装，以便文档保持专业和可发布。
3. 作为维护者，我希望该问题有后端回归测试，以便后续 prompt 或 agent 调整不会重新污染 Proposal。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 右栏 AI writing assistant 中的润色/生成指令。
- 系统输入: 当前 Document markdown、Plan、Doc Agent session result、可选模板/图集/项目上下文。
- 依赖输入: `doc_creation_agent` system prompt 与 `GeneratePlan` 生成链路。

### 4.2 输出

- 页面/接口输出: `/doc-creation/plans/:id/generate` 返回的 `proposal.preview_markdown` 不含对话式前缀。
- 数据输出: `document_change_proposals.preview_markdown` 与结构化 `markdown_patch` 的目标 markdown 均为最终文档内容。
- 日志/指标输出: 本次不新增运行时日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/doccreation`: Plan 生成 Proposal 的服务层。
- `internal/bootstrap`: system skill seed 中的 `doc_creation_agent` prompt。

### 5.2 涉及接口

- `POST /api/v1/doc-creation/plans/:id/generate` 响应内容质量改善，接口形状不变。

### 5.3 涉及配置

- system skill seed 内容变更；服务启动时会刷新 system skill。

### 5.4 涉及数据/存储

- 不新增字段，不迁移历史数据。
- 新生成 Proposal 的 `preview_markdown` 会被清理。

### 5.5 涉及部署/运维

- 需要后端重新部署/重启，使服务代码和 system skill seed 生效。

## 6. 约束条件

- 技术约束: markdown 是 Document 真源，不能用前端隐藏替代后端修复。
- 时间约束: 本任务采用最小修复，不扩大为 agent 输出结构化 JSON 的大改。
- 兼容性约束: 旧 Proposal 仍按原逻辑应用；不改 API schema。
- 安全/权限约束: 不放宽 Document owner 校验。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 清理逻辑误删合法首段 | 文档内容缺失 | 低 | 只在命中明确聊天式开场且存在后续 markdown 结构时清理 |
| 仅改 prompt 仍无法约束模型 | 问题复发 | 中 | 服务层增加确定性后处理作为保护 |
| 现场已有污染文档未被修复 | 用户仍能看到历史污染 | 中 | 明确本次只修新生成内容，历史内容需单独人工或脚本清理 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Proposal 不含聊天式前缀 | agent 返回“好的...我将...”开场时，`preview_markdown` 从真正 markdown 标题开始 | US-1, US-2 |
| AC-2 | 清洁 agent 输出不被改写 | 已是纯 markdown 的 agent 输出保持原样 | US-1 |
| AC-3 | 回归测试覆盖正确 seam | `go test ./pkg/api/doccreation` 通过，并包含失败模式测试 | US-3 |
| AC-4 | 输出契约明确 | `doc_creation_agent` prompt 明确只输出最终 markdown，不输出计划/解释/确认语 | US-2, US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 现场部署由父任务或运维执行；本 worktree 只提供代码与本地验证证据。
- 是否存在阻塞: 当前无。
