# 验证记录

## 静态检查

- `rg` 确认 `ListDraftProposals`、`ListProposals`、`GetProposalTrace`、`ApplyProposal`、`RejectProposal`、`SaveProposalDiagramAsset` 只存在于 `handler_proposals.go`。
- `wc -l` 确认 `handler.go` 降为 558 行，新增 `handler_proposals.go` 139 行。
- `git diff --check` 通过。

## 测试

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建

```bash
go build ./cmd/server
```

结果：通过。构建生成的根目录 `server` 二进制已删除，未纳入提交。

## Diff 审阅

本次 diff 为 Proposal handler 机械搬迁：

- `handler.go` 删除六个 Proposal handler。
- `handler_proposals.go` 新增同一批函数。
- `RegisterRoutes` 未变更。

## 未验证项

未做真实 HTTP 冒烟，因为本次没有改路由注册、请求 DTO、响应 DTO 或 Service 调用。
