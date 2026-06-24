# 方案设计

## 候选方案

### 方案 A：拆出 `proposal_apply.go`

将 Proposal apply / reject / conflict / revision write 方法移动到同包新文件 `proposal_apply.go`。

优点：文件 locality 直接提升；调用点不变；现有测试覆盖；不新增浅 interface。

缺点：仍然是 `doccreation` 包内 module，没有形成外部 package。

### 方案 B：同时抽出 Proposal repository

把 Proposal 读取、状态更新、Revision 创建封装成 repository。

优点：未来可能提升数据库访问复用。

缺点：当前只有一个 adapter，且事务上下文、metadata helper 与 Document 更新紧密耦合。强行抽 repository 会把调用 interface 做得接近实现本身，是浅 module。本轮不采用。

### 方案 C：移动 Generate Plan 中 auto apply 分支

把 `GeneratePlan` 的 auto apply 分支也拆进新文件。

优点：所有 auto/confirm apply 路径更集中。

缺点：会把 Proposal 生成和 Proposal 应用一起改，范围扩大。本轮只移动 apply helper，使 Generate Plan 调用不变。

## 最终方案

采用方案 A。新增 `pkg/api/doccreation/proposal_apply.go`，移动：

- `ApplyProposal`
- `markOwnedProposalConflicted`
- `applyPendingProposalWithTx`
- `RejectProposal`

保留：

- `GeneratePlan` 主流程在 `service.go`。
- markdown patch 算法在 `markdown_patch.go`。
- handler 和 DTO 不变。

## 实施切片

1. 创建任务文档。
2. 新增 `proposal_apply.go`，放入原有方法块与所需 imports。
3. 从 `service.go` 删除相同方法块。
4. `gofmt`。
5. 跑测试与 build。
6. 补验证和交付文档，提交并推送。

## 接口 / 数据结构变更

无。

## 兼容性

- `Service.ApplyProposal` 和 `Service.RejectProposal` 方法签名不变。
- `GeneratePlan` auto apply 继续调用 `s.applyPendingProposalWithTx`。
- Proposal 状态流转、Revision 字段、错误返回不变。

## 回滚方案

如验证失败，把 `proposal_apply.go` 中方法块移回 `service.go`，删除 `proposal_apply.go`。没有数据和接口变更，回滚只影响文件布局。

## 验证方案

- `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/proposal_apply.go`
- `rg` 确认 apply 方法位于 `proposal_apply.go`
- `go test -count=1 ./pkg/api/doccreation`
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
- `go build ./cmd/server`
- `git diff --check`
