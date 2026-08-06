# 交付总结

本任务把 `GeneratePlan` 中的 Proposal 构造 Implementation 抽到新的 `proposal_build.go`。抽取后的内部 Module 以 `proposalBuildInput` 接收 Plan、Document、CurrentRevision、模板、source project、diagram references、agent result 和 user id，返回尚未持久化的 `DocumentChangeProposal`。

实施后，`plans_generation.go` 从 207 行降到 138 行，更聚焦 Plan 执行事务的顺序：取 Plan、验证上下文、创建或查找 Document、构造 Proposal、落库、写 trace、按需 auto apply。Proposal 的 generated_by、session id、evidence refs、diagram/citation 后处理、markdown patch、conflict 状态等规则集中到 `proposal_build.go`，提高了 Locality。

验证已通过 `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 和 `git diff --check`。本切片闭环完成，可以继续拆 Plan 执行事务中的 Document target 准备或 Proposal 持久化片段。
