# 验证记录

## 结构检查

执行：

```bash
rg -n "TestApplyProposalUsesStructuredAppendSectionPatch|TestApplyProposalMarksStructuredReplaceSectionConflict|TestApplyProposalFallsBackToLegacyPreviewWithoutMarkdownPatch|TestApplyProposalFallsBackToPlanSourceProjectIDs" pkg/api/doccreation/*test.go
```

结果：

- `TestApplyProposalUsesStructuredAppendSectionPatch` 位于 `service_proposal_apply_test.go`
- `TestApplyProposalMarksStructuredReplaceSectionConflict` 位于 `service_proposal_apply_test.go`
- `TestApplyProposalFallsBackToLegacyPreviewWithoutMarkdownPatch` 位于 `service_proposal_apply_test.go`
- `TestApplyProposalFallsBackToPlanSourceProjectIDs` 位于 `service_proposal_apply_test.go`
- `service_test.go` 不再包含这四个 Proposal apply 测试函数

## 格式化

执行：

```bash
gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_proposal_apply_test.go
```

结果：成功。

## 单包测试

执行：

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

## 回归测试

执行：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建验证

执行：

```bash
go build ./cmd/server
rm -f server
```

结果：构建通过，已删除本地构建产物。

## Diff 检查

执行：

```bash
git diff --check
```

结果：通过，无空白问题。

## 结论

本次变更只移动 Proposal apply 服务测试，并清理 `service_test.go` 中迁移后不再使用的 `errors` import；未改变 production Interface、业务 implementation 或数据结构。验证通过。
