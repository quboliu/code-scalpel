# 交付总结

本任务把 `prepareDocAgentRequest` 从 `plans_generation.go` 拆到新的 `agent_request.go`，保留函数内容和调用方式不变。

实施后，`plans_generation.go` 更聚焦 Plan → Proposal / Revision 的事务闭环；Doc Agent request 的 Plan 查询、source project 验证、diagram set 验证、Document 构造、模板回退选择等 Implementation 集中到 `agent_request.go`，提高了 agent request Module 的 Locality。

验证已通过 `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 和 `git diff --check`。本切片闭环完成，可以作为继续拆分 `GeneratePlan` 事务逻辑前的干净基线。
