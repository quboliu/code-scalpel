# 验证记录

## 结构检查

`GeneratePlan` 现在通过内部 helper 构造未持久化 Proposal：

```text
pkg/api/doccreation/plans_generation.go:93: proposal, err = buildDocumentChangeProposal(...)
pkg/api/doccreation/proposal_build.go:13: type proposalBuildInput struct
pkg/api/doccreation/proposal_build.go:24: func buildDocumentChangeProposal(...)
```

文件行数变化：

- `plans_generation.go`：207 行降到 138 行
- `proposal_build.go`：新增 107 行

`GeneratePlan` 保留事务控制、Document 创建/查找、`tx.Create`、trace graph 持久化和 auto apply；generated_by、agent session、evidence refs、diagram/citation 后处理、markdown patch、conflict 状态和 `DocumentChangeProposal` 结构体组装集中到 `proposal_build.go`。

## 测试与构建

| 验证项 | 结果 |
| --- | --- |
| `gofmt -w pkg/api/doccreation/plans_generation.go pkg/api/doccreation/proposal_build.go` | 通过 |
| `go test -count=1 ./pkg/api/doccreation` | 通过 |
| `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| `go build ./cmd/server` | 通过 |
| `rm -f server` | 已清理构建产物 |
| `git diff --check` | 通过 |

## 行为结论

本切片没有修改 `GeneratePlan`、`DocAgentRunner`、markdown patch、Proposal apply 或 Revision 的外部 Interface。现有 `TestGeneratePlanUsesDocAgentRunnerResult` 和 `TestGeneratePlanStripsDocAgentConversationalPreamble` 继续通过，说明 agent preview、session id、generated_by、agent skill slug、trace graph、聊天式前缀清理和 patch JSON 行为保持不变。
