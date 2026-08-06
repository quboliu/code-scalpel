# 02 现状分析

## 文档信息

- Task ID: 202606081408-graph-query-snapshot-module
- 日期: 2026-06-08
- 证据来源: 四个并行设计 subagent 实读代码 + 主持人核验

## 1. 当前实现位置

- 图谱访问核心：`pkg/graph/neo4j/client.go`（~3017 行，26 导出方法）+ `analysis.go`（动词方法 `GetCallers`/`AnalyzeImpact` 等）。
- 通用形状：`client.go:676-695` `GraphData{Nodes[]Node{ID,Type,Name,Properties}, Edges[]Edge{Source,Target,Type,Properties}}`——**已是通用 node/edge，可复用**。
- 裸逃生口：`ExecuteRead`/`ExecuteWrite`（client.go:49/60，读写同一对象，一步之遥）、`ExecuteCypherQuery`（client.go:2273）。
- 只读校验：`ValidateReadOnlyCypher`（client.go:2029，**大写子串黑名单**）；`sanitizeGeneratedCypher`（service.go:1265，查是否含 LIMIT）。
- kind 真源：`proto/ir/v1/analysis.proto` `enum NodeType`（19 类）+ `enum EdgeType`（CONTAINS/CALLS/IMPORTS/IMPLEMENTS/READS/WRITES/CFG_*…）——**跨语言共享契约**。

## 2. 三处平行声明同一批动词（重复轴一）

| 表面 | 位置 | 形态 |
| --- | --- | --- |
| agent tools | `pkg/agent/tools/*.go`（calls.go:12-35 等，每个 Tool 8 方法） | LLM 动词 get_callers/callees/impact/impl/... |
| MCP tools | `pkg/mcp/server.go:80-398`（~20 条 AddTool + 类型化 args + handler，经 makeHandler:370） | 几乎同一批动词 |
| HTTP | `pkg/api/graph/`（service 方法） | project/file/package graph、CFG、catalog、insight、QA |

三者最终都落到那 26 个 client 方法，或经逃生口绕过。`max_depth` 默认在 calls.go:34=3、server.go:164 又写一遍——**drift 已发生**。

## 3. Cypher 泄漏与不安全（重复轴二 + 安全问题）

- `service.go:1402-1413`：CFG 用 `fmt.Sprintf("...function_id: '%s'...", safeFuncID)` **字符串插值**进 Cypher（代码注释自带歉意）。
- `graph_advanced.go:39/62/85/176`：裸 `ExecuteRead`+手写 `MATCH`，深度 `fmt.Sprintf("[*1..%d]", maxDepth)` 插值。
- `pkg/rag/pipeline.go:101/141`：`GetGraphSchema` + 运行 **LLM 生成的 Cypher**。
- `pkg/mcp/server.go`：`execute_cypher` 直接暴露给 MCP 客户端，project_id 隔离仅在描述里"说明"（server.go:359）未强制。

## 4. ~30 动词归为五形态

| 形态 | 代表 | 返回 |
| --- | --- | --- |
| 子图遍历 | get_callers/callees、analyze_impact、find_all_paths、get_transitive_deps、file/package graph、GetNeighborEntities | node+edge 子图 |
| 实体详情 | get_entity_detail、get_file_declarations、get_source_code | 单实体+邻接 |
| 搜索检索 | search_entities、VectorSearch、FulltextSearch、hybrid_retrieve | 排序实体列表 |
| 聚合洞察 | graph_statistics、hotspots、complexity、coupling、circular_deps、dead_code | 全图分析 |
| 逃生口 | execute_cypher（+ LLM 生成） | 任意行 |

关键观察：**遍历类几乎都归约成「种子集 + 遍历规格 → 子图」**；get_callers 与 get_callees **就是同一 Cypher 换 In/Out 方向**（analysis.go:454 vs 475）。

## 5. 不可测证据（候选 #6）

- `pkg/rag/retriever.go:102` 持有具体 `*neo4j.Client`；142/172/207 调 VectorSearch/FulltextSearch/GetNeighborEntities；241 的 `RRFFuse3` 是纯逻辑却焊死在 live driver 上 → **无法单测**。
- `pkg/agent/tools/graph_advanced.go`、`pkg/api/graph/service.go` 同理。

## 6. 依赖归类

Neo4j = **远程但自有**（DEEPENING 类别 3）→ 端口 + Neo4j 生产 adapter + 内存测试 adapter。两 adapter = 真 seam。Cypher 不跨端口（为未来非 Cypher 后端留口）；逃生口单独隔离一条 dialect。

## 7. 影响上下游

- 上游调用方：rag/agent-tools/mcp/api-graph 改为依赖外层 Catalog/角色接口。
- 下游：Neo4j driver 收进 neo4jstore adapter。
- 旁路：写路径（ExecuteWrite，分析结果落库）不在本任务读路径范围，单独保留。
