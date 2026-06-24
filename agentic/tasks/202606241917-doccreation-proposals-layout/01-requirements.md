# 需求分析

## 背景

`pkg/api/doccreation/service.go` 在拆出 document、collaborator、Proposal 图表资产保存后仍有 1131 行。文件顶部仍混放 Proposal 列表、Proposal 归属查询、Proposal 应用时的 source/template/diagram 上下文解析，以及通用校验和 markdown helper。

本轮继续做低风险结构整理：把已经围绕 Proposal 生命周期形成的查询与上下文解析 helper 搬到独立文件。

## 目标

- 新增 Proposal 专门文件，集中承载 `ListProposals`、`findOwnedProposal*` 和 Proposal 应用上下文解析 helper。
- 让 `service.go` 顶部更接近只保留构造、依赖注入和通用校验。
- 不改变 Proposal 应用、Reject、Trace、保存图表资产、Revision provenance 的行为。

## 非目标

- 不改 Proposal apply 事务逻辑。
- 不改 source project、template version、diagram set 的通用校验规则。
- 不改 SQL 条件、权限模型、错误值或 HTTP 响应结构。
- 不处理 Dependabot 漏洞告警。

## 用户故事

作为维护者，我希望 Proposal 的“列表、归属查询、应用时上下文回填”集中在一个文件里，这样排查 Proposal 应用或 Revision provenance 时，可以从 `proposals.go` 进入，而不是在 `service.go` 前几百行和其它文件之间跳转。

## 输入输出

- 输入：`service.go` 中 Proposal 查询和 Proposal 上下文解析 helper。
- 输出：新增 `pkg/api/doccreation/proposals.go`，`service.go` 删除对应实现。

## 影响范围

- `pkg/api/doccreation/service.go`
- 新增 `pkg/api/doccreation/proposals.go`
- 本任务文档目录

## 约束

- 只做同 package 机械搬迁。
- 不改函数名、签名、错误处理、SQL 和排序。
- 通用校验 helper 仍保留在 `service.go`，避免扩大本轮范围。

## 风险

- `proposal_apply.go`、`documents.go`、`trace.go`、`proposal_diagrams.go` 都依赖 `findOwnedProposal*`，搬迁后必须保持同 package 可见性。
- 搬迁后 `service.go` import 可能出现未使用的 `errors` 或 `gorm`，需要由 gofmt/build 暴露并修正。
- Proposal 上下文 helper 依赖通用校验和 JSON helper，必须保留调用关系不变。

## 验收

- `ListProposals`、`findOwnedProposal`、`findOwnedProposalWithDB`、`sourceProjectIDsForProposalWithDB`、`templateVersionIDForProposalWithDB`、`diagramUsagesForProposalWithDB` 位于 `proposals.go`。
- `service.go` 不再承载上述 Proposal 方法。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
