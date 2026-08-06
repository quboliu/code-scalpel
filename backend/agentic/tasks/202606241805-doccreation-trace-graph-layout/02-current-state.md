# 现状分析

## 当前实现位置

Proposal Trace Graph 当前集中在 `pkg/api/doccreation/service.go` 约 774-1066 行：

- `Service.GetProposalTrace`
- `Service.traceGraphForProposal`
- `Service.persistTraceGraphForProposalWithDB`
- `synthesizeTraceGraph`
- `synthesizeTraceEdges`
- `eventTypeForTraceStep`
- `namespaceForTraceStep`
- `traceStepName`
- `traceStepOutputJSON`
- `normalizeTraceStatus`
- `traceJSONOrDefault`
- `traceJSONOrWrapped`
- `marshalTraceJSON`

## 关键路径

1. handler 层 `pkg/api/doccreation/handler.go` 的 `GetProposalTrace` 解析用户与 Proposal ID。
2. handler 调用 `Service.GetProposalTrace`。
3. service 校验 Proposal 归属，读取可选 `AgentSession` 与 legacy `AgentStep`。
4. `traceGraphForProposal` 优先读取已持久化的 `AgentTraceEvent` / `AgentTraceEdge`。
5. 没有持久化 graph 时，使用 legacy `agent_steps` 合成事件和边，保证旧数据也能呈现统一图形。
6. Proposal 被接受时，`persistTraceGraphForProposalWithDB` 在事务内补写 trace graph。

## 上下游关系

- 上游：Document Proposal、Agent Session、Agent Step。
- 下游：handler response DTO、前端 trace graph 展示、审计与回溯。
- 横向复用：`dlp_adapter.go` 与 `web_search.go` 使用 `marshalTraceJSON` 写 trace 相关 JSON 字段。

## 已知问题

- `service.go` 仍然过大，包含多个领域子流程，Proposal Trace Graph 虽然内部自洽，但与 Document CRUD、Plan、模板、DLP、web search 逻辑相邻，阅读成本偏高。
- Trace graph 已经是一个相对完整的 module，但目前没有文件级 locality。
- 当前只有一个实现路径，不适合为了本次整理引入新的 interface 或 adapter；那会制造浅 seam。

## 现有验证

`pkg/api/doccreation/service_test.go` 中已有以下行为测试：

- `TestGetProposalTraceReturnsOwnedSessionSteps`
- `TestGetProposalTraceWithoutSessionReturnsEmptySteps`
- `TestGetProposalTraceReturnsPersistedGraphEvents`

这些测试覆盖 owned Proposal、legacy steps 合成、无 session 兜底、已持久化 graph 优先返回等关键行为。

## ADR / 领域约束

`CONTEXT.md` 已定义 Document / Proposal / Revision 等文档创作术语；本次沿用 Proposal 表述，不新增术语。

ADR 0016 要求统一 Agent Harness 保留全轨迹与 trace 审计能力。本次只调整文件布局，不改变 trace 事件、边、session 或 proposal 语义，与 ADR 0016 不冲突。
