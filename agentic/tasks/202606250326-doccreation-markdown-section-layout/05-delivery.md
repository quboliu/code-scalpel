# 交付总结

本任务将 markdown heading / section 解析与替换工具从 `proposal_render.go` 移动到新增的 `markdown_sections.go`，并将 `defaultSpacePathForDocument` 移动到新增的 `documents_space_paths.go`。`proposal_render.go` 现在更聚焦于 Proposal preview 渲染、模板替换、来源范围和图表块渲染。

本次重构提升了 Module locality：markdown 结构规则集中在一个 package-private Module，供 preview、patch apply、diagram extraction 复用；Space export 默认路径策略从 preview 文件中移出。所有函数 Interface 和 Implementation 行为保持不变。

验证已完成：`go test -count=1 ./pkg/api/doccreation`、`go test -count=1 ./pkg/api/... ./pkg/agent/...`、`go build ./cmd/server`、`git diff --check` 均通过。

闭环结论：本切片完成并验证通过，可继续推进 `proposal_render.go` 剩余渲染职责收敛，或转向 `plans_generation.go` 的事务编排拆分。
