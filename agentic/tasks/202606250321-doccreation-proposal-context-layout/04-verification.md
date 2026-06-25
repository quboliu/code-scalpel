# 验证记录

## 结构检查

`rg -n "sourceProjectIDsForProposalWithDB|templateVersionIDForProposalWithDB|diagramUsagesForProposalWithDB" pkg/api/doccreation`：

- 三个函数定义均位于 `pkg/api/doccreation/proposal_context.go`。
- 调用点仍只有 `pkg/api/doccreation/proposal_apply.go` 的 `applyPendingProposalWithTx`。

## 测试

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| doccreation 包测试 | `go test -count=1 ./pkg/api/doccreation` | 通过 |
| API + agent 宽范围测试 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 通过 |
| server 构建 | `go build ./cmd/server` | 通过 |
| diff 检查 | `git diff --check` | 通过 |

`go build ./cmd/server` 生成的本地 `server` 二进制已删除，避免污染工作区。

## 行为保持检查

本次移动未修改函数签名和函数体逻辑：

- `sourceProjectIDsForProposalWithDB` 仍然 patch 优先，Plan fallback，最后执行 owner-scoped source project validation。
- `templateVersionIDForProposalWithDB` 仍然 patch 优先，Plan fallback，且通过 `findTemplateVersionWithDB` 校验访问权限。
- `diagramUsagesForProposalWithDB` 仍然 patch 优先，Plan fallback，最后使用 diagram references 生成 usages JSON。

## 结论

验证通过。该切片只改变 Proposal context 推导 Implementation 的文件归属，不改变 Proposal apply 的 Interface 和运行行为。
