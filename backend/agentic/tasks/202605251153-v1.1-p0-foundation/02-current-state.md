# 02-现状分析：v1.1 P0 启动前的 CS 现状

> task-id：202605251153-v1.1-p0-foundation

---

## 1. 词表层（P0.1 现状）

- ✅ `proto/ir/v1/analysis.proto` 已有 18 NodeType + 32 EdgeType 完整 enum
- ❌ `pkg/graph/neo4j/writer.go:728-731` 把 `EDGE_TYPE_CFG_TRUE_BRANCH` 短名映射为 `CFG_TRUE`，但其它边类型无统一短名约定
- ❌ Writer 把未识别 EdgeType 静默 fallback 为 `RELATED`
- ❌ Writer 可能把未识别 NodeType 映射为 `Unknown` label
- ❌ 现有 Neo4j 数据中可能混杂多少非 enum 边类型，**未知**

## 2. Worker 层（P0.2 现状）

- `pkg/worker/worker.go:546-655 executeJob` 每次接到 Job 全量跑：
  - S3 下载 zip
  - sandbox 解压
  - 调用语言 analyzer 全量扫描
  - `Client.WriteIRIncremental`（含 phase 1 MERGE 节点 / phase 2 删全项目 active 边后重建 / phase 3 mark Deleted）
  - 写 snapshot 元数据
- `internal/models/generation_run.go:31` 有 `SourceFingerprint` 但仅 codeset 级单 hash
- `internal/models/project.go:27` `Project.ID` 是 `uuid.UUID`
- 现有 `WriteIRIncremental` 关键约束：**会删全项目 active 边 + 标记未触达 nodes 为 `:Deleted`** —— 这就是为何 v1.1 不做 PARTIAL_UPDATE（codex r1 反馈）
- Worker 间无项目级互斥锁

## 3. Agent 层（P0.3 现状）

- `pkg/agent/system_prompt.go:60` `SystemPromptBuilder.Build` 已有分段缓存架构
- 当前 system prompt 已含 SectionIdentity / Workflow / ToolUsage / OutputFormat / Safety / Memory / Environment / ToolsHint / BudgetHint / RelayContext / CustomPrompt 11 段
- **缺**：`SectionGraphFirst` —— 声明"Neo4j 是预构建索引"的约束段
- 当前 7 个产品内置 skill 的 prompt 可能含"反复读源码"风格引导（v1.1 不清理 skill prompt，仅加 graph-first 段）

## 4. MCP 层（P0.3 + P1.1 现状）

- `pkg/mcp/server.go` 已注册 20+ tool：
  - **navigation**：list_packages / list_package_contents / get_entity_detail / get_file_declarations
  - **dependencies**：get_imports / get_transitive_deps / detect_circular_deps
  - **search**：search_entities
  - **call graph**：get_callers / get_callees / get_call_path / get_call_hotspots
  - **impact**：analyze_impact
  - **types**：get_implementations / get_interfaces_of
  - **data flow**：get_field_access / detect_write_conflicts
  - **quality**：get_complexity_report / detect_dead_code / get_coupling_report
  - **concurrency**：get_goroutine_launches
- `cmd/mcp/main.go` 是 MCP server stdio 入口
- initialize response 中**无 tool selection by intent / common chains / anti-patterns** playbook

## 5. Benchmark / Eval 层（P0.4 现状）

- **完全无**系统化 retrieval / agent 改进 evaluation
- 现有冒烟测试不含 token / accuracy 比较
- 已有 Prometheus + Grafana（`deployments/docker-compose.yml`）但**无 benchmark 趋势仪表盘**

## 6. 与 v1.0 关系

v1.0 全部模块（Code / Space / Diagrams / Workbench / Skills / Tack / Tasks / Generation）正常工作。v1.1 P0 不引入新模块，**仅补这 4 处地基**：
- 词表 canonical 化
- Worker 增量基线
- Agent graph-first 引导
- Benchmark 体系建立

完整对比 v1.0 vs v1.1 范围见 `docs/research/v1.1-rd-guidance.md` §0 一页摘要。

---

## 关键事实核实纪录（codex 两轮评审 + 我的核实）

| 论断 | 证据 |
|---|---|
| proto enum 18 NodeType + 32 EdgeType | `proto/ir/v1/analysis.proto` enum NodeType/EdgeType |
| Neo4j 用 label 表示类型 | `pkg/graph/neo4j/client.go:182,267,397,501,1738` 等大量 `labels(n)` 用法 |
| Project.ID UUID | `internal/models/project.go:28` |
| WriteIRIncremental 删全项目边 | `pkg/graph/neo4j/writer.go:215` recreateEdges 注释 |
| extractImplements 已存在 | `pkg/analyzer/golang/implements.go:19` |
| MCP 20+ tool 实名 | `pkg/mcp/server.go:71-316` 注册 |
| CFG_TRUE 短名 vs CFG_TRUE_BRANCH 长名 | `pkg/analyzer/golang/cfg.go:268-270` 产长名 vs `pkg/graph/neo4j/writer.go:728-731` 映射短名 |

所有事实经 codex 两轮评审独立核实，未发现错位。
