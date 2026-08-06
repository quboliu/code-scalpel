# 设计方案

## 候选方案

| 方案 | 内容 | 判断 |
| --- | --- | --- |
| A | 保持现状 | `GeneratePlan` 继续混合事务编排和 Proposal 构造，后续重构成本高 |
| B | 直接把整个事务拆成大 helper | 变化过大，容易混入 Document 创建、Proposal 持久化和 auto apply 行为 |
| C | 只抽出未持久化 Proposal 构造 Module | 范围小，Interface 清晰，行为易验证 |

## 最终方案

采用方案 C。

## 变更点

- 新增 `proposal_build.go`。
- 定义内部输入结构 `proposalBuildInput`。
- 定义内部 helper `buildDocumentChangeProposal(input proposalBuildInput) (models.DocumentChangeProposal, error)`。
- `GeneratePlan` 保留事务控制、`tx.Create`、trace 持久化和 auto apply，只调用 helper 获取 Proposal。

## Interface 与 Seam

本切片不新增外部 Seam，也不修改任何公开 Interface。`proposalBuildInput` 和 `buildDocumentChangeProposal` 都是 package 内部 Implementation。`DocAgentRunner`、`GeneratePlan`、Proposal apply 的 Interface 均保持不变。

## Leverage 与 Locality

- Leverage：未来新增 Proposal patch 字段、evidence 规则、generated_by 规则时只改 Proposal 构造 Module。
- Locality：`GeneratePlan` 更聚焦事务顺序，Proposal 的复杂规则集中到一个文件。

## 验证方案

1. `rg` 确认 helper 位置和调用。
2. `go test -count=1 ./pkg/api/doccreation`。
3. `go test -count=1 ./pkg/api/... ./pkg/agent/...`。
4. `go build ./cmd/server`。
5. `git diff --check`。
