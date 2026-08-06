# 验证记录

## 验证范围

本次是文件布局级重构，验证重点是：

- `ApplyProposal` / `RejectProposal` 方法签名和行为不变。
- `GeneratePlan` auto apply 继续能调用 `applyPendingProposalWithTx`。
- Proposal conflict、applied、rejected 状态流转不变。
- Revision metadata 回填不变。
- 构建产物不混入 Git。

## 实际执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 格式化 | `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/proposal_apply.go` | 通过 |
| 符号位置确认 | `rg -n "func \\(s \\*Service\\) ApplyProposal|func \\(s \\*Service\\) RejectProposal|func \\(s \\*Service\\) applyPendingProposalWithTx|func \\(s \\*Service\\) markOwnedProposalConflicted" pkg/api/doccreation/service.go pkg/api/doccreation/proposal_apply.go` | 通过，主实现位于 `proposal_apply.go` |
| doccreation 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API / agent 相关测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| whitespace 检查 | `git diff --check` | 通过 |
| 构建产物检查 | `ls -l server 2>/dev/null || true` + `git ls-files --error-unmatch server >/dev/null 2>&1; printf '%s\n' $?` | 确认生成的 `server` 为未跟踪构建产物 |
| 构建产物清理 | `rm server` | 已清理 |

## 结果

Proposal apply 相关测试、API/agent 相关测试和 server build 均通过。未发现编译、格式、空白或构建产物残留问题。
