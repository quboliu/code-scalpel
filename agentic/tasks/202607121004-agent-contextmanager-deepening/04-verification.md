# 04 验证记录（调研阶段）

## 文档信息

- Task ID：`202607121004-agent-contextmanager-deepening`
- 状态：现状与设计树验证完成；产品 Implementation 尚未开始

## 推送验证

用户明确授权后，先推送上一轮两仓既有安全提交与架构报告：

- 后端 pre-push：`make gate` 通过；vet、lint、build、全量 Go tests 通过，总 coverage 45.9%（floor 45%）；推送到 `8ebd79a`。
- 前端 pre-push：lint 仅既有 warning；typecheck、127 files / 673 tests、production build、4 项真实 Studio ST smoke 通过；推送到 `12f1b0d`。

## 专项运行证据

| 命令 | 结果 |
| --- | --- |
| `go run ./agentic/tasks/202607121004-agent-contextmanager-deepening/evidence` | 复现 Snip orphan、首响应前后 180k→108k window、cross-session blocking/breaker |
| `go test ./agentic/tasks/.../evidence -run TestProductionBoundaryOrderDropsKeptRecentOnResume -count=1 -v` | 通过缺陷证据：`persisted=5 resumed=1` |
| `go run ./agentic/tasks/.../evidence/contracts` | 复现 legacy summary orphan、corrupt row orphan、first-request blind spot、reactive no-op |
| `go test ./pkg/agent -run 'Test(SnipStrategy|ContextWindowManager|MaybeCompact)' -count=1 -v` | 通过；证明 legacy 弱预期当前为绿 |
| `go test ./pkg/agent/contextmanager -count=1 -v` | 30 项 canonical 测试通过 |
| `go test ./pkg/agent ./pkg/agent/contextmanager -count=1` | 通过；证明矛盾路径同时受当前门禁认可 |

## 证据判读

- 现有绿测不能替代症状级正确性：一套测试要求完整 pairing，另一套测试明确期待 orphan。
- 真实 store 证据使用 production append 顺序，推翻手工 `boundary -> recent` fixture 的假绿。
- 证据程序位于任务目录，不修改产品 Go 文件、不调用真实 LLM、不产生外部副作用。

## Implementation 阶段待执行

- 新 contract suite 首先预期红，再实施转绿。
- `go test -race` 覆盖同 Conversation 并发 append/compact。
- `go test ./pkg/agent/...`、`go vet ./...`、`make gate`。
- 使用 deployed endpoint 走真实 Agent 多轮、tool error、长 tool result 与重启 resume 症状路径；不得只以 curl 200 或单测代替。
- 若涉及容器部署，按隔离栈纪律执行；当前调研阶段不部署。

## 提交门禁记录

- 第一次 `git push origin main` 被 pre-push 在 `golangci-lint` 阶段拒绝：两份任务 evidence 程序触发 `gocritic/rangeValCopy`。
- 未绕过 hook；改为索引遍历后复跑 evidence 与 lint，再 amend 同一提交。
