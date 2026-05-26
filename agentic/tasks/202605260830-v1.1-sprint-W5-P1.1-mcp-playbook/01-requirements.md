# 01-需求分析：W5 · P1.1 MCP playbook（server-instructions）

> task-id：202605260830-v1.1-sprint-W5-P1.1-mcp-playbook
> 上游：[kickoff §3 W5 P1.1](../202605252330-v1.1-sprint-kickoff/03-design.md#3-p1-gatew5-w8路线概览)

---

## 1. 背景

W1+W2+W3 完成 v1.1 P0 全部主线。MCP server (`pkg/mcp/server.go`) 已注册 20+ tool（list_packages / get_callers / etc）但 **initialize response 没有 server-instructions playbook** —— MCP 客户端（Claude / Codex / Cursor）连上来后只看到 tool list 没看到"什么场景用什么工具组合"的指引。

v1.1 P0.3 agent graph-first prompt 已经引导 graph-first，但 P1.1 MCP playbook 把"如何选 tool"的指引内嵌到 MCP 协议层，覆盖所有 MCP 客户端（不限 CS 自家 agent）。

## 2. 目标

- 写 MCP server-instructions playbook（markdown 格式）：
  - **Tool selection by intent**：按意图选工具（"找入口路由" / "调用关系" / "实现类" / 数据流 / 搜索）
  - **Common chains**：常见工具 chain 模式
  - **Anti-patterns**：反模式提示
- 嵌入到 `pkg/mcp/server.go` 通过 `//go:embed` + `mcp.ServerOptions{Instructions: ...}`
- 验证 MCP initialize response 真返回 playbook
- 加 v1.1 新 metric `codescalpel_mcp_initialize_total` emit 在 initialize handler（catalog §4.6 W2 P0.4 已落 metric 定义）

## 3. 非目标

- 不改具体 tool 的 schema / 行为（已 20+ tool 落 main）
- 不引入新 MCP tool（v1.1 P1.1 仅 playbook 文档化已有 tool）
- 不接入第三方 MCP 客户端真实采访（推 P1 gate 验收 W8）

## 4. 输入输出

| 输入 |
|---|
| `pkg/mcp/server.go`（NewServer + 20+ tool 注册）|
| go-sdk `mcp.ServerOptions.Instructions` 字段 |
| `docs/research/v1.1-rd-guidance.md` §3.1 MCP playbook 设计原则 |

| 输出 |
|---|
| `pkg/mcp/instructions/playbook.md`（新，~150-200 行 markdown）|
| `pkg/mcp/instructions.go`（新，go:embed 嵌入 + getter）|
| `pkg/mcp/server.go`：NewServer 第二参数 `*mcp.ServerOptions{Instructions}` |
| `pkg/mcp/server_test.go`（新）：验 playbook embed + initialize response |
| `pkg/metrics/mcp.go`：`mcp_initialize_total` emit hook |

## 5. 约束

- Playbook 全部用新加坡中文
- 不超过 ~200 行（避免 prompt bloat）
- 引用真实 tool 名（按 server.go 实际注册）
- Anti-patterns 来自 v1.1 sprint 调研（reference-comparison + UA #152/#153 等）
- 不引入新 dep

## 6. 风险

| 风险 | 缓解 |
|---|---|
| Playbook 引用不存在的 tool 名 | grep server.go tool 名严格对照 |
| Instructions 过长 → 客户端 prompt bloat | 控制 < 200 行；分级（必须看 / 可选看）|
| MCP 客户端不读 Instructions（未实现协议）| Claude / Codex 都支持；其它客户端按规范 |

## 7. 验收

- ✅ `pkg/mcp/instructions/playbook.md` 落盘
- ✅ `pkg/mcp/server.go` NewServer 传 `Instructions` 字段
- ✅ test 验 embed 后 string 非空
- ✅ test 验 initialize handler 调用 `codescalpel_mcp_initialize_total` Counter
- ✅ go build/test/vet 全过
- ✅ 真客户端验证（推 P1 gate 验收 W8）
