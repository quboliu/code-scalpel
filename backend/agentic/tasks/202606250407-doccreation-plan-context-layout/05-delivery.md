# 交付总结

本任务把 `GeneratePlan` 中的 Plan 生成上下文加载逻辑抽到新的 `plan_generation_context.go`。新的内部 Module `preparePlanGenerationContextWithDB` 负责加载 source project ids、template version 和 diagram references，并保留对 `plan.SourceProjectIDs` 的规范化内存回写。

实施后，`plans_generation.go` 从 111 行降到 97 行，事务编排更清晰：取 Plan、准备生成上下文、准备目标 Document、构造 Proposal、落库 trace、按需 auto apply。

同时新增 `TestGeneratePlanBuildsProposalWithPlanContext`，直接证明 source/template/diagram 会进入 Proposal patch 和 evidence refs。验证已通过 `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 和 `git diff --check`。本切片闭环完成。
