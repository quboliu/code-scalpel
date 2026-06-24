# 03-design.md

## 方案

- 新增模型：
  - `AgentTraceEvent`：session/proposal/document/plan 关联、sequence、event_type、namespace、name、status、tool_name、input/output/evidence JSON、started/completed/duration。
  - `AgentTraceEdge`：session/proposal 关联、source_event_id、target_event_id、edge_type、metadata。
- AutoMigrate 加入两个模型。
- Service 层 `GetProposalTrace` 返回 `traceEvents` 和 `traceEdges`。
- 如果没有持久化 events，则用 proposal + steps 合成：proposal event -> step events，edges 用 sequential/control_flow。
- Frontend API 增加 `DocCreationTraceEvent` / `DocCreationTraceEdge`。
- Workbench Doc trace panel 增加 execution graph 概览与事件列表。

## 兼容性

- 旧 proposal/session 不需要迁移；trace endpoint 自动合成 graph。
- 现有 `steps` 字段保留。

## 验证

- Go 单测覆盖有 steps 时合成 events/edges。
- 前端 `tsc` 通过。
