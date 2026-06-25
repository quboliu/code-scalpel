# 需求分析

## 背景

持续重构 `pkg/api/doccreation` 时，`proposals.go` 仍同时承担 Proposal 列表/归属查找，以及 Proposal 应用阶段的上下文推导。后者用于创建 Revision 元数据，不属于列表查询的核心职责。

## 目标

- 将 Proposal 应用所需的源项目、写作范式版本、图集使用推导移动到独立文件。
- 保持 `Service` 方法 Interface 不变，不修改业务行为。
- 提升 Proposal 模块的 locality：列表查询逻辑与 apply 上下文准备分开维护。

## 非目标

- 不重写 Proposal apply 流程。
- 不改 patch JSON schema。
- 不新增数据库字段或迁移。
- 不移动 `shared_helpers.go` 中的通用 JSON 解析函数。

## 用户故事

作为维护者，我希望打开 `proposals.go` 时只看到 Proposal 列表和归属查找；打开 Proposal apply 相关文件时能更容易定位创建 Revision 前的 context 推导。

## 输入输出

- 输入：现有 `proposals.go`、`proposal_apply.go` 和 `shared_helpers.go`。
- 输出：新增 `proposal_context.go`，承载 Proposal apply context 推导。

## 影响范围

- `pkg/api/doccreation/proposals.go`
- `pkg/api/doccreation/proposal_context.go`

## 约束

- 只做 Implementation 归位，不改变对外 Interface。
- 错误处理、nil 行为、fallback 顺序必须保持不变。
- 需通过 doccreation 相关 Go 测试和构建。

## 风险

- 移动函数时遗漏 import，导致编译失败。
- 若误改 fallback 顺序，可能影响 Revision 的 source/template/diagram 元数据。

## 验收

- `sourceProjectIDsForProposalWithDB`、`templateVersionIDForProposalWithDB`、`diagramUsagesForProposalWithDB` 不再位于 `proposals.go`。
- 相关调用仍能编译和测试通过。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- 更宽范围的 `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
