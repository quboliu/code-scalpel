# 01 需求分析

## 背景

PRD 要求用户能看到 agent 执行过程、生成后回看 trace，并在工作台中查看 citation/evidence。Stage 2 已让 proposal/revision 记录 `session_id`，Stage 3 已让 proposal 保存结构化 patch。下一步需要把这些数据通过标准 API 与 UI 串起来，而不是只停留在数据库字段。

## 目标

- 提供 proposal trace API，按用户 ownership 返回 proposal、agent session、agent steps、evidence refs。
- 前端在 Workbench Doc 右栏展示真实 session id、agent steps、patch 状态和 evidence refs。
- 无 `session_id` 的 rule-based fallback proposal 也必须清楚显示“无 agent session”，不伪造 trace。
- Evidence refs 可点击查看原始引用 JSON，满足 citation drill-down 的第一版闭环。

## 非目标

- 不实现完整 `agent_trace_events` execution graph；PRD 允许 MVP 先复用现有 `agent_steps`。
- 不实现外部网页 snapshot 或联网引用校验；Stage 4 先覆盖内部 project/template/diagram evidence。
- 不做复杂 citation chip 深链跳转到项目文件；后续可在 evidence detail 上继续扩展。

## 验收标准

- 后端测试覆盖 proposal trace 返回 owned session steps。
- 后端测试覆盖无 session proposal 返回空 steps 且不报错。
- 前端类型检查通过。
- API/browser smoke 通过。
