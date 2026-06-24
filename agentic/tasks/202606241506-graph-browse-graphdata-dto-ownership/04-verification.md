# 04 验证记录

## 文档信息

- Task ID: 202606241506-graph-browse-graphdata-dto-ownership
- 需求标题: 收口 GraphBrowse GraphData DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本轮验证覆盖 GraphBrowseReader 的 `ProjectGraph`、`SubgraphByEntityIDs`、`SubgraphByNames` 三个基础 graph 方法，Neo4j adapter mapping、memstore fake、project graph API response、legacy QA graph enrichment、unified QA side-panel graph enrichment，以及 API/agent 编译回归。

## 2. 静态检查

### 2.1 GraphBrowse GraphData 方法搜索

命令：

```bash
rg -n "ProjectGraph\\(.*neo4jclient\\.GraphData|SubgraphByEntityIDs\\(.*neo4jclient\\.GraphData|SubgraphByNames\\(.*neo4jclient\\.GraphData|SubgraphsByEntityIDs\\s+map\\[string\\]\\*neo4jclient\\.GraphData|SubgraphsByNames\\s+map\\[string\\]\\*neo4jclient\\.GraphData|ProjectGraphs\\s+map\\[ProjectGraphKey\\]\\*neo4jclient\\.GraphData" pkg/graph/query pkg/api/graph --glob '*.go'
```

结果：无命中。`ProjectGraph`、`SubgraphByEntityIDs`、`SubgraphByNames` 及对应 fake map 已不再使用 `neo4jclient.GraphData`。

### 2.2 Neo4j graph DTO 剩余范围

命令：

```bash
rg -n "neo4jclient\\.GraphData|neo4j\\.GraphData|neo4jclient\\.Node|neo4j\\.Node|neo4jclient\\.Edge|neo4j\\.Edge" pkg/graph/query pkg/api/graph --glob '*.go'
```

结果：

- Neo4j `GraphData/Node/Edge` 在 `pkg/graph/query/neo4jstore/graph_data_adapter.go` 和 adapter test 中作为 storage DTO 输入出现。
- API graph 仍保留 `GraphResponse.Edges []neo4j.Edge`、`QAGraphData` 等公共响应结构，这是本轮设计明确不改的兼容层。
- CodeDisplay、GraphResponse、KnowledgeGraph builder 等剩余 Neo4j DTO 使用点不属于本轮 GraphBrowse GraphData seam。

### 2.3 Diff 检查

命令：

```bash
git diff --check
```

结果：通过，无 whitespace error。

## 3. 自动化测试

### 3.1 首次目标包测试

命令：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：失败一次。原因是 `unified_qa.go` 的 subgraph closure 已改为 `*query.GraphData`，但遗漏 `pkg/graph/query` import。补齐 import 后重跑通过。

### 3.2 目标包测试

命令：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

覆盖点：

- `GraphBrowseReader` 新签名可被 API graph、QA panels 和 fake adapter 编译使用。
- project graph response 保留 layout version 和 node/edge counts。
- unified QA graph panel 仍能通过 subgraph enrichment 补边。
- legacy QA graph enrichment 仍能按 source name 生成 `QAGraphData`。

### 3.3 API 与 agent 回归

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

### 3.4 构建验证

命令：

```bash
go build ./cmd/server
```

结果：通过。

## 4. 冒烟验证

本轮未启动服务做人工 HTTP/SSE 冒烟。原因：变更为内部 Go DTO ownership 收口，且 API graph 测试覆盖 project graph、legacy QA graph enrichment 与 unified QA side-panel graph enrichment。HTTP/SSE payload shape 未改动。

## 5. 风险复核

| 风险 | 验证结论 |
| --- | --- |
| QA panel subgraph fetcher 类型未同步 | 已迁移到 `*query.GraphData`，相关测试通过 |
| ProjectGraph layout version 丢失 | graph browse readmodel 测试通过 |
| package/layout DTO 被误迁移 | `GraphBrowseReader` 仍保留 package/layout DTO，后续单独切片 |

## 6. 验证结论

本任务达到验收标准。GraphBrowse 的三个基础 GraphData 方法已使用 query-owned DTO；Neo4j GraphData 知识集中到 Neo4j adapter mapping 层。Project graph 与 QA graph enrichment 未发现回归。
