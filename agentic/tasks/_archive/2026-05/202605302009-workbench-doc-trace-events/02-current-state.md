# 02-current-state.md

## 当前实现

- `internal/models/agent_session.go` 定义 `AgentSession`。
- `internal/models/agent_step.go` 定义线性 `AgentStep`。
- `cmd/server/main.go` AutoMigrate 当前包含 `AgentSession` 和 `AgentStep`。
- `pkg/api/doccreation/service.go` 的 `GetProposalTrace` 返回 proposal、session 和 steps。
- `pkg/api/doccreation/dto.go` 的 `ProposalTraceResponse` 只有 `proposal/session/steps/evidence_refs`。
- Workbench Doc 前端 `ProposalEvidencePanel` 只展示 steps 和 metadata。

## 缺口

- 没有 trace events/edges 表。
- 没有 graph 形态 DTO。
- 没有 namespace/tool/evidence 关联字段。
- 后续外部联网和 DLP 无统一审计落点。
