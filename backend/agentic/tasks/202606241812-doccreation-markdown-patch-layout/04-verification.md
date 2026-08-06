# 验证记录

## 验证范围

本次是文件布局级重构，验证重点是：

- markdown patch 类型与算法移动后，Proposal 生成与应用行为不变。
- `agent_runner.go` 对 `parsePlanSelectionAnchor` 的包内调用仍可编译。
- `range_edit_test.go` 与 `service_test.go` 中 patch 相关测试继续通过。
- 构建产物不混入 Git。

## 实际执行

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 格式化 | `gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/markdown_patch.go` | 通过 |
| 符号位置确认 | `rg -n "type markdownPatchDocument|type markdownPatchOperation|type rangeAnchor|func buildMarkdownPatchForProposal|func applyProposalMarkdownPatch|func applyMarkdownPatchDocument|func stripDocAgentConversationalPreamble|const markdownPatchFormatV1|docCreationRuleStub" pkg/api/doccreation/service.go pkg/api/doccreation/markdown_patch.go` | 通过，patch 实现在 `markdown_patch.go`，`docCreationRuleStub` 留在 `service.go` |
| doccreation 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API / agent 相关测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| whitespace 检查 | `git diff --check` | 通过 |
| 构建产物检查 | `ls -l server 2>/dev/null || true` + `git ls-files --error-unmatch server >/dev/null 2>&1; printf '%s\n' $?` | 确认生成的 `server` 为未跟踪构建产物 |
| 构建产物清理 | `rm server` | 已清理 |

## 结果

现有 patch 与 Proposal apply 行为测试全部通过，相关包测试与 server build 通过。未发现编译、格式、空白或构建产物残留问题。
