# 需求分析

## 背景

当前重构目标是持续提升 Code Scalpel 的代码布局与可维护性。本轮聚焦 `pkg/api/doccreation` 中 `GeneratePlan` 的剩余编排复杂度：前几轮已经把 Plan 上下文准备、目标 Document 准备、Proposal 构造拆开，但 Proposal 持久化、trace graph 补齐、auto apply 仍直接暴露在 `GeneratePlan` 的事务实现里。

## 目标

- 将 `GeneratePlan` 里「生成 Proposal 后的执行阶段」收拢成一个内部 Module。
- 保持现有业务行为不变：confirm 模式只创建 pending Proposal，auto 模式继续自动应用并返回新 Revision。
- 保持公共 Interface 不变：不修改 handler、HTTP contract、数据库 schema 或前端调用。
- 增加最小必要测试，覆盖 auto apply 的事务结果和 trace 持久化。

## 非目标

- 不做代码生成质量、markdown patch 算法、trace graph 语义的重构。
- 不调整 Proposal partial apply 契约；ADR 0008 已明确当前仍是整体 apply。
- 不处理现有依赖漏洞告警。
- 不做前端视觉或交互改动。

## 用户故事

作为维护者，我希望 `GeneratePlan` 只表达 Plan 生成流程的高层步骤，而不是知道 Proposal 持久化、trace、auto apply 的全部细节，这样后续重构或排查 Proposal 执行问题时能在一个局部 Module 内完成。

## 输入输出

- 输入：已确认的 `DocCreationPlan`、当前用户、目标 Document、构造好的 `DocumentChangeProposal`。
- 输出：持久化后的 Proposal、更新后的 Document、可选的自动应用 Revision。

## 影响范围

- 主要影响 `pkg/api/doccreation` 内部代码布局。
- 测试影响 `pkg/api/doccreation/service_generation_test.go`。
- 不影响 API 路由、模型定义、迁移和前端。

## 约束

- 必须遵守 ADR 0008 的整体 Proposal apply 契约。
- 必须保持 `GeneratePlan` 返回值语义兼容。
- 必须在事务内完成 Proposal 创建、trace 持久化和 auto apply。
- 必须按 AGENTS 工作流记录分析、设计、验证和命令。

## 风险

- auto apply 分支如果返回对象赋值不一致，可能导致调用方拿到旧 Revision 或旧 Document。
- trace graph 如果在 Proposal 创建前后顺序变化，可能漏持久化或重复持久化。
- 如果抽象过深，会制造只有一个 Adapter 的假 Seam。本轮只做私有内部 Module，不引入新外部 Interface。

## 验收标准

- `GeneratePlan` 不再直接包含 `tx.Create(&proposal)`、`persistTraceGraphForProposalWithDB`、`applyPendingProposalWithTx` 的编排细节。
- auto apply 测试证明 Proposal 已 applied、Revision 已更新、Document 当前 Revision 指向自动应用结果、trace event 已持久化。
- `go test -count=1 ./pkg/api/doccreation` 通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...` 通过。
- `go build ./cmd/server` 通过。
- `git diff --check` 通过。
