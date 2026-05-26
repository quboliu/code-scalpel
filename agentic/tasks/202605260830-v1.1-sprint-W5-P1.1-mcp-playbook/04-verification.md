# 04-验证：W5 P1.1 MCP playbook

> task-id：202605260830-v1.1-sprint-W5-P1.1-mcp-playbook
> 状态：✅ **代码闭环**（真实客户端验证留 P1 gate W8）

---

## 实测结果

| 项 | 状态 | 备注 |
|---|---|---|
| `pkg/mcp/instructions/playbook.md` 落盘 | ✅ ~180 行 markdown |
| `pkg/mcp/instructions.go` //go:embed | ✅ |
| `pkg/mcp/server.go NewServer` 加 ServerOptions.Instructions | ✅ |
| `pkg/mcp/server.go` InitializedHandler emit metric | ✅ codescalpel_mcp_initialize_total |
| `pkg/mcp/server_test.go` 4 单测 | ✅ 全过 |
|  - TestPlaybook_NonEmpty | ✅ |
|  - TestPlaybook_ContainsRequiredSections | ✅ |
|  - TestPlaybook_ReferencesRealTools (18 tool 名校对) | ✅ |
|  - TestPlaybook_MentionsCardinalAntiPatterns | ✅ |
| `go build ./pkg/mcp/...` | ✅ |
| `go vet ./pkg/mcp/...` | ✅ |
| 真实 MCP 客户端验 initialize response 带 Instructions | ⏳ P1 gate W8 验收时（Claude / Codex / Cursor 接入测） |

## 测试覆盖

```
=== RUN   TestPlaybook_NonEmpty
=== RUN   TestPlaybook_ContainsRequiredSections
=== RUN   TestPlaybook_ReferencesRealTools
=== RUN   TestPlaybook_MentionsCardinalAntiPatterns
--- PASS: All 4 tests (0.011s)
```

Test §3 (ReferencesRealTools) 自动校对 18 个 tool 名，防止 playbook 与 server.go 注册漂移。

## 关键设计

- **Instructions 字段是 MCP 标准**：go-sdk v1.4.1 `ServerOptions.Instructions` 在 initialize response 返回，所有合规 MCP 客户端会收到
- **InitializedHandler 接 notifications/initialized**：客户端连上来后会发；emit metric 反映实际连接数（不是 capability negotiation 次数）
- **client_name 暂用 "unknown"**：go-sdk 未直接暴露 client_info；增强留 W8 P1 gate 后

## 未做（P1 gate W8 接力）

- 真实 Claude Desktop / Codex / Cursor 客户端 sniff initialize response 验 Instructions 真返回
- A/B 比较：MCP client 用 playbook vs 不用 playbook 的 token / tool_calls 差异
- 解决 client_name 获取（go-sdk PR or local middleware）
