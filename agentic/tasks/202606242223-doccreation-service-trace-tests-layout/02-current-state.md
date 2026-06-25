# 现状分析

## 当前实现位置

Proposal trace production implementation 位于：

- `pkg/api/doccreation/trace.go`：`GetProposalTrace`、trace graph 合成与读取
- `pkg/api/doccreation/handler_proposals.go`：`GetProposalTrace` handler
- `pkg/api/doccreation/dto.go` / `dto_responses.go`：trace response 转换与结构
- `internal/models/agent_trace_event.go`：`AgentTraceEvent` 与 `AgentTraceEdge`

测试当前仍位于 `pkg/api/doccreation/service_test.go`：

- `TestGetProposalTraceReturnsOwnedSessionSteps`
- `TestGetProposalTraceWithoutSessionReturnsEmptySteps`
- `TestGetProposalTraceReturnsPersistedGraphEvents`

## 关键路径

测试覆盖以下行为：

- Proposal 关联 AgentSession 时，返回 session、按 step number 排序的 AgentStep、合成 trace events 与 edges。
- Proposal 没有 session 时，返回空 session / steps，但仍合成 proposal_created event。
- 已持久化 trace events 时优先返回持久图，不再合成替代 events。

## 已知问题

`service_test.go` 同时承载 Proposal apply、preview helper、template recommendation、trace 等测试。trace 测试与 apply 测试相邻但语义不同，维护 trace graph 时 locality 不足。

## 影响上下游

本次只移动测试函数。同 package 下仍可复用 `newDocCreationTestDB` 与 `seedDocCreationProposalFixture`。Go test 发现机制不受文件名变更影响。

## 架构判断

`service_trace_test.go` 不是新 seam。真实 seam 仍是 `GetProposalTrace` 的 Service Interface；新文件只是让 trace graph 测试 implementation 与 trace production implementation 更贴近，提高 locality。
