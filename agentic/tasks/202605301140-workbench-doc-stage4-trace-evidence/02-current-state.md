# 02 现状分析

## 当前后端

- `DocumentChangeProposal` 已有 `session_id` 和 `evidence_refs`。
- `DocumentRevision` 已有 `session_id`、`source_project_ids`、`diagram_usages`。
- `agent_sessions` 和 `agent_steps` 已存在，并有 `/agent/sessions/:id/steps` API。
- `doccreation` 聚合 API 没有 proposal trace endpoint；前端如果要查 steps，需要自己知道 agent API 是否注册，且要自己拼接权限语义。

## 当前前端

- `/workbench/doc` 已有 `ProposalEvidencePanel`。
- 面板会从 `proposal.patch_json` 和 `proposal.evidence_refs` 解析来源、模板和图表。
- 面板没有加载 agent session/steps，也不能点击 evidence refs 查看详情。

## 缺口

- 缺少以 doc proposal ownership 为边界的 trace API。
- 缺少 session/steps 在 Workbench Doc 内的展示。
- Evidence refs 只是静态文字，不支持 drill-down。

## 影响范围

- 后端新增只读 API，不改变既有 response shape。
- 前端新增 query 和展示，不影响编辑/生成/apply 流程。
