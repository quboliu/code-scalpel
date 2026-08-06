# 设计方案

## 候选方案

### 方案 A：保持现状，只补测试

优点：改动最小。

缺点：无法改善 `GeneratePlan` 的 Locality，Proposal 执行顺序仍暴露在主编排中。

### 方案 B：新增私有执行 Module

新增 `proposal_execution.go`，定义一个内部输入结构和结果结构，把 Proposal 创建、trace graph 持久化、auto apply 收拢到 `persistGeneratedProposalWithDB`。

优点：提高 `GeneratePlan` 的 Depth；执行顺序集中在一个 Implementation；测试可以围绕生成路径验证执行结果。

缺点：新增一个小文件和私有结构，需要避免过度抽象。

### 方案 C：抽出公共 Interface 或 Adapter

把 Proposal 执行做成可替换 Interface。

优点：未来可替换执行实现。

缺点：当前只有一个 Adapter，会制造假 Seam；不符合「Two adapters = real seam」原则。

## 最终方案

采用方案 B。新增私有内部 Module，不新增公共 Interface，不引入 Adapter。

## Module 设计

### `persistGeneratedProposalWithDB`

Interface：

- 输入：`tx`、`userID`、`plan`、`doc`、`proposal`。
- 输出：持久化后的 Proposal、当前 Document、可选的 auto apply Revision。
- 错误：透传 Proposal 创建、trace graph、auto apply 的错误。

Implementation：

1. `tx.Create(&proposal)`。
2. `persistTraceGraphForProposalWithDB`。
3. 如果 `plan.ApplyMode == auto`，调用 `applyPendingProposalWithTx`。
4. 返回结果结构，供 `GeneratePlan` 更新 `proposal`、`doc`、`currentRevision`。

## 实施切片

1. 新增 `pkg/api/doccreation/proposal_execution.go`。
2. 修改 `GeneratePlan`，让事务主体调用 `persistGeneratedProposalWithDB`。
3. 新增 `TestGeneratePlanAutoAppliesGeneratedProposal`。
4. 运行 doccreation 单测、相关 API/agent 单测、server build、diff check。

## 兼容性

- HTTP contract 不变。
- 数据库 schema 不变。
- 返回值语义不变。
- 旧 Proposal 与 Revision 数据不受影响。

## 回滚方案

如出现问题，可删除 `proposal_execution.go` 并把 `GeneratePlan` 中原三段执行逻辑恢复为内联实现。因为无 schema 与公共 Interface 变更，回滚风险低。

## 验证方案

- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server && rm -f server`
- `git diff --check`
