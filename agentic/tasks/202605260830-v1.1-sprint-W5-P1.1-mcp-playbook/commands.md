# commands.md：W5 P1.1 MCP playbook

> task-id：202605260830-v1.1-sprint-W5-P1.1-mcp-playbook

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `grep -n "Instructions\|ServerOptions\|NewServer" go-sdk/mcp/server.go` | 定位 go-sdk 标准 hook 字段 | ✅ ServerOptions.Instructions line 62 |
| 2 | Write 5 sub-task 文档 | 落盘 design | ✅ |
| 3 | Write `pkg/mcp/instructions/playbook.md`（~180 行）| playbook 内容 | ✅ |
| 4 | Write `pkg/mcp/instructions.go`（//go:embed）| go embed | ✅ |
| 5 | Edit `pkg/mcp/server.go` NewServer | 接 ServerOptions.Instructions + InitializedHandler emit metric | ✅ |
| 6 | Write `pkg/mcp/server_test.go` (4 cases) | 单测 | ✅ |
| 7 | `go build/test/vet ./pkg/mcp/...` | 验证 | ✅ 4 test pass |
| 8 | `git add ... + commit` | 闭环 | ⏳ |
