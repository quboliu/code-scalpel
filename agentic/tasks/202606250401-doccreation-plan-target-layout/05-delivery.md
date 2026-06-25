# 交付总结

本任务把 `GeneratePlan` 中目标 Document 准备逻辑抽到新的 `plan_target_document.go`。新的内部 Module `preparePlanTargetDocumentWithDB` 在同一事务内处理两条路径：无目标 Document 时创建 Document 与初始 Revision 并回写 Plan；已有目标 Document 时查找 Document 与当前 Revision 并更新 Plan 状态。

实施后，`plans_generation.go` 从 138 行降到 111 行，更接近纯事务编排：读取 Plan、验证上下文、准备目标 Document、构造 Proposal、落库 trace、按需 auto apply。目标 Document 准备规则集中到一个 Module，提高了 Locality。

同时新增 `TestGeneratePlanCreatesTargetDocumentWhenPlanHasNoTarget`，补足此前未覆盖的新建 Document 路径。验证已通过 `go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server` 和 `git diff --check`。本切片闭环完成。
