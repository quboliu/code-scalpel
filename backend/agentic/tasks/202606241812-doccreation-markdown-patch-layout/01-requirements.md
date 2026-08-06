# 需求分析

## 背景

`pkg/api/doccreation/service.go` 仍包含大量职责。当前 Proposal 的 markdown patch 类型、range anchor 解析、patch 生成、patch 应用和 agent 输出清洗逻辑集中在文件后半段，与 Document / Plan / Proposal / Template / DLP 等逻辑混排。

这些函数是 Proposal 生成与应用之间共用的核心算法：`GeneratePlan` 生成结构化 patch，`ApplyProposal` 再按 patch 写入 Revision。它们已有单独测试覆盖，但没有文件级 locality。

## 目标

- 新增 `pkg/api/doccreation/markdown_patch.go`。
- 将 markdown patch 类型与纯算法从 `service.go` 移入新文件。
- 保持 `GeneratePlan`、`ApplyProposal`、`agent_runner.go`、现有测试调用不变。
- 不改变 Proposal 整体原子应用契约。

## 非目标

- 不实现逐块 / per-operation 采纳 Proposal。
- 不调整 handler、DTO、数据库 schema 或模型字段。
- 不改变 patch JSON 格式。
- 不引入新的 interface、adapter 或抽象层。
- 不处理安全漏洞告警。

## 用户故事

作为维护 Doc Workbench 的工程师，我希望 markdown patch 的构造、解析和应用规则集中在一个文件里，这样后续要处理 Proposal conflict、range anchor 或 patch 格式演进时，可以直接定位到算法 module，而不是在 `service.go` 的大文件后半段查找。

## 输入输出

- 输入：`service.go` 中 markdown patch 类型与函数块。
- 输出：`markdown_patch.go` 承载相同实现，调用点无需改动。

## 影响范围

- 后端包：`pkg/api/doccreation`。
- 调用点：
  - `GeneratePlan` 调用 `stripDocAgentConversationalPreamble`、`buildMarkdownPatchForProposal`。
  - `ApplyProposal` 调用 `applyProposalMarkdownPatch`。
  - `agent_runner.go` 调用 `parsePlanSelectionAnchor`。
  - `range_edit_test.go` 与 `service_test.go` 直接使用包内 patch 类型和函数。

## 约束

- 先分析、后设计、再改代码。
- 本轮只做文件布局，不做行为重构。
- `docCreationRuleStub` 属于 preview/rendering 占位文案，继续留在 `service.go` 的渲染逻辑附近。
- 所有任务文档使用新加坡中文。

## 风险

- 新文件 imports 遗漏会造成编译失败。
- 若误移动 `docCreationRuleStub` 或渲染函数，可能扩大职责边界。
- 若 patch 函数移动不完整，会造成 patch 生成与应用分散。

## 验收标准

- `service.go` 不再包含 markdown patch 类型与 patch 算法函数。
- `markdown_patch.go` 包含 `markdownPatchDocument`、`rangeAnchor`、`buildMarkdownPatchForProposal`、`applyProposalMarkdownPatch`、`applyMarkdownPatchDocument` 等 patch 相关实现。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
