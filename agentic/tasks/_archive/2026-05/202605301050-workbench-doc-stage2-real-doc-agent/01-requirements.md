# 01 需求分析

## 背景

PRD 要求 Workbench Doc 不是简单的文档管理页，而是 prompt-first 的跨项目创作环境。Agent 生成或修改文档必须走 proposal pipeline，用户确认前不能直接覆盖正文；MVP trace 可以先复用现有 `agent_steps`。

Stage 1 已闭环手写优先、草稿保护、revision、skill governance 和 smoke 总回归。下一阶段需要把 `GeneratePlan` 从 deterministic MVP stub 推进到真实 Doc Agent 生成链路。

## 目标

- 当后端存在 agent runtime 时，`/doc-creation/plans/:id/generate` 必须启动 `doc_creation_agent` skill session。
- proposal 必须记录 `session_id`，用于后续 trace/steps 回看。
- agent 成功时，proposal preview 使用 agent session result，而不是继续使用固定占位文案。
- proposal 仍然保持 confirm/auto apply 两种模式：
  - confirm：停在 pending proposal，不直接覆盖正文。
  - auto：自动 apply proposal，并生成 revision。
- agent 失败时不能静默伪装成成功的 stub。
- 本地没有 agent runtime 的环境保留规则 fallback，避免无 Neo4j/LLM 的 dev smoke 全断；fallback 不写 `session_id`，语义透明。

## 非目标

- 本阶段不做 Markdown AST 精准 patch；Stage 3 再处理结构化 patch 和冲突策略深化。
- 本阶段不做完整 `agent_trace_events` execution graph；PRD 允许 MVP 先复用现有 `agent_steps`。
- 本阶段不做联网搜索、外部网页引用和 citation chip 深化；Stage 4 再处理。

## 验收标准

- 单元测试覆盖：有 fake agent runner 时，GeneratePlan 使用 agent 输出生成 proposal，并写入 `session_id`。
- 单元测试覆盖：proposal apply 后 revision 继承 proposal 的 `session_id`。
- 后端 targeted 测试通过。
- 现有 API/browser smoke 在无 agent runtime 的独立栈仍通过，证明 fallback 透明兼容。
