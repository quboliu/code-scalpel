# 需求分析

## 背景

上一轮已将 markdown section helper 从 `proposal_render.go` 移出。当前 `proposal_render.go` 仍包含 Workbench Doc 图表 markdown 块的渲染与 engine 白名单，而同一白名单也被 Proposal diagram asset 保存逻辑使用。图表 markdown 块规则已经不是 Proposal preview 的私有实现细节。

## 目标

- 将 Workbench Doc 图表 markdown 块渲染、注入和 engine 规范化规则移动到独立文件。
- 保持 Proposal preview、Proposal diagram extraction 和 diagram asset 保存行为不变。
- 继续降低 `proposal_render.go` 的职责混杂度。

## 非目标

- 不修改支持的 diagram engine 列表。
- 不修改 `workbench-doc-diagram:` marker 格式。
- 不重写 diagram asset 保存流程。
- 不引入新的 public Interface 或 Adapter。

## 用户故事

作为维护者，我希望 Workbench Doc 的 markdown 图表块规则集中在一个 Module 中，preview 渲染和 diagram asset 保存都复用同一套规则。

## 输入输出

- 输入：`proposal_render.go`、`proposal_diagrams.go`、`plans_generation.go`。
- 输出：新增 `markdown_diagrams.go`，承载图表 markdown 块相关 helper。

## 影响范围

- `pkg/api/doccreation/proposal_render.go`
- `pkg/api/doccreation/markdown_diagrams.go`

## 约束

- 所有函数名、参数、返回值保持不变。
- 只做 Implementation 归位，不改变业务行为。
- 需通过 doccreation 包测试、API + agent 宽范围测试、server build。

## 风险

- 移动后 import 未收敛导致编译失败。
- 若误改 engine fallback，会影响 Proposal preview 和 diagram asset 保存。

## 验收

- `renderDiagramBlocksMarkdown`、`ensureDiagramBlocksInMarkdown`、`markdownDiagramEngine`、`allowedDiagramEngine` 不再位于 `proposal_render.go`。
- 函数调用点保持不变。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
