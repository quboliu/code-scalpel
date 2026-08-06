# 02-现状分析：W5 P1.1 MCP playbook

> task-id：202605260830-v1.1-sprint-W5-P1.1-mcp-playbook
> main HEAD：`9fed9c1`

---

## 1. 已落地

| 项 | 文件 | 状态 |
|---|---|---|
| MCP server | `pkg/mcp/server.go` (387 行) | ✅ 20+ tool 注册 |
| MCP cmd entry | `cmd/mcp/main.go` (72 行) | ✅ stdio entry |
| 20+ MCP tool | server.go register*Tools | ✅ navigation/deps/callchain/impact/type/dataflow/quality/concurrency/snapshot/query |
| go-sdk dep | `github.com/modelcontextprotocol/go-sdk@v1.4.1` | ✅ |
| `mcp.ServerOptions.Instructions` 字段 | go-sdk 源码 line 62 | ✅ 标准 hook |
| metric `codescalpel_mcp_initialize_total` | `pkg/metrics/mcp.go` (W2 P0.4 落地) | ✅ 定义 in catalog |

## 2. 未做（W5 P1.1 任务）

| 项 | 描述 |
|---|---|
| Playbook markdown 内容 | tool selection by intent / common chains / anti-patterns |
| Embed 到 server.go | NewServer 第二参数从 nil 改 `&ServerOptions{Instructions}` |
| `mcp_initialize_total` emit hook | InitializedHandler 调 Inc()  |
| Test | 验 embed + initialize response 真带 Instructions |

## 3. 现有 NewServer 调用

```go
server := mcp.NewServer(&mcp.Implementation{
    Name:    "code-scalpel",
    Version: "1.0.0",
}, nil)  // ← 第二参数 nil；W5 改为 *ServerOptions{Instructions: playbookContent, InitializedHandler: ...}
```

## 4. 已注册 tool 清单（playbook 引用源）

按 register*Tools 分组：
- **navigation**: list_packages / list_package_contents / get_entity_detail / get_file_declarations
- **dependencies**: get_imports / get_transitive_deps / detect_circular_deps
- **callchain**: get_callers / get_callees / get_call_path / get_call_hotspots
- **impact**: analyze_impact
- **types**: get_implementations / get_interfaces_of
- **dataflow**: get_field_access / detect_write_conflicts
- **quality**: get_complexity_report / detect_dead_code / get_coupling_report
- **concurrency**: get_goroutine_launches
- **search**: search_entities
- **snapshot**: get_snapshot_info / list_snapshots
- **query**: execute_cypher (read-only)
