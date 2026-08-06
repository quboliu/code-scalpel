# 交付总结：拆出 Plan 核心 DTO 文件

本任务已完成 `doccreation` Plan / Proposal / Preset DTO 的纯布局重构。新增 `pkg/api/doccreation/dto_plan.go`，集中 Plan / Preset request、Plan / Proposal / Preset response，以及 `toProposalResponse`、`toPlanResponse`、`toPresetResponse` mapper；删除迁移后空壳 `dto_requests.go`，并把 `dto_responses.go` 收窄为通用 `ErrorResponse`。外部 JSON contract、binding tag、函数名、handler/service 调用点和测试行为保持不变。

验证已通过：`go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check`。本轮提升了 Plan / Proposal / Preset 协议 Module 的 Locality；`dto.go` 已降至 55 行，后续可单独处理 `templateVersionRecord` 与通用 helper 的归属。任务闭环。
