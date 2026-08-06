# 需求分析

## 背景

`doccreation` 的多个 Document Revision 写入路径仍重复手写默认字段，例如 `PatchJSON: "{}"`、`SourceProjectIDs: "[]"`、`DiagramUsages: "[]"`、`ApplyMode: confirm`。上一轮已经把 parent Revision 快照不变量集中到 `currentRevisionIDSnapshot`，本轮继续收拢 Revision 默认字段构造，降低新增 Revision 路径时漏填字段的风险。

## 目标

- 新增一个私有内部 Module，统一填充 Document Revision 默认字段。
- 迁移生产 Revision 写入点，移除重复默认值手写。
- 保持各业务路径的差异字段不变，例如 `ChangeKind`、`Summary`、`DocumentTemplateVersionID`、Proposal source/diagram 溯源。
- 补充针对默认字段 Module 的测试。

## 非目标

- 不统一所有 Revision 写入事务。
- 不改变 Proposal apply、DLP、Restore、Fork、手动编辑的业务语义。
- 不修改数据库 schema、HTTP contract 或前端。
- 不处理依赖漏洞和 lint warning。

## 用户故事

作为维护者，我希望创建 Revision 时的默认 JSON 和默认 apply mode 由一个 Module 保证，而不是散落在多个 caller 中手写。这样新增 Revision 写入路径时，只需要提供业务差异字段，默认值遗漏可以集中避免。

## 影响范围

- `pkg/api/doccreation/documents_revisions.go`：新增默认字段 helper。
- `pkg/api/doccreation/documents.go`、`documents_revision_actions.go`、`dlp.go`、`proposal_revision_write.go`：迁移生产 Revision 构造。
- 新增或更新测试覆盖 helper 默认值和保留显式字段。

## 约束

- helper 只填空值，不覆盖 caller 显式设置的字段。
- `ApplyMode` 仅在空时默认 confirm；Proposal auto apply 必须保留 auto。
- `PatchJSON`、`SourceProjectIDs`、`DiagramUsages` 仅在空时填 `{}` / `[]` / `[]`。
- 必须按 AGENTS 记录分析、设计、验证和命令。

## 风险

- 如果 helper 覆盖显式字段，会破坏 Proposal apply 的 source/diagram 溯源。
- 如果只迁移部分路径，默认值知识仍会分散。
- 如果 helper 变成宽泛 builder，会形成浅 Module；本轮只集中默认字段，不接管事务写入。

## 验收标准

- 生产代码中不再重复手写 `PatchJSON: "{}"`、`SourceProjectIDs: "[]"`、`DiagramUsages: "[]"`、`ApplyMode: models.DocumentApplyModeConfirm` 的组合。
- helper 测试证明空值会填默认，显式 source/diagram/apply mode 会保留。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server && rm -f server` 通过。
- `git diff --check` 通过。
