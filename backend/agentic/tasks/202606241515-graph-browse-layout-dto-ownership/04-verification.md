# 04 验证记录

## 文档信息

- Task ID: 202606241515-graph-browse-layout-dto-ownership
- 需求标题: 收口 GraphBrowse LayoutCommunities DTO ownership
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本轮验证覆盖 `GraphBrowseReader.LayoutCommunities` interface、Neo4j adapter mapping、memstore fake、API graph `GetLayoutCommunities` 转换路径，以及 API/agent 编译回归。

## 2. 静态检查

### 2.1 LayoutCommunities seam 搜索

命令：

```bash
rg -n "LayoutCommunities\\(.*neo4jclient\\.LayoutCommunitiesData|LayoutData\\s+map\\[string\\]\\*neo4jclient\\.LayoutCommunitiesData|neo4jclient\\.LayoutCommunityData|neo4jclient\\.LayoutCommunityEdgeData" pkg/graph/query pkg/api/graph --glob '*.go'
```

结果：

- `GraphBrowseReader.LayoutCommunities` 不再返回 Neo4j DTO。
- `GraphBrowseFake.LayoutData` 不再使用 Neo4j DTO。
- Neo4j layout DTO 只在 `pkg/graph/query/neo4jstore/layout_adapter.go` 和 `layout_adapter_test.go` 中作为 adapter 输入出现。

### 2.2 Package DTO 边界确认

命令：

```bash
rg -n "PackageGraph\\(.*neo4jclient\\.PackageGraphData|PackageStructure\\(.*neo4jclient\\.PackageStructureData|LayoutCommunities\\(|LayoutData|LayoutCommunitiesData" pkg/graph/query pkg/api/graph --glob '*.go'
```

结果：

- `PackageGraph` / `PackageStructure` 仍返回 Neo4j DTO，这是本轮未处理范围。
- `LayoutCommunities` 已迁移为 query DTO。

### 2.3 Diff 检查

命令：

```bash
git diff --check
```

结果：通过，无 whitespace error。

## 3. 自动化测试

### 3.1 目标包测试

命令：

```bash
go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

覆盖点：

- `GraphBrowseReader.LayoutCommunities` 新签名可被 API graph 和 fake adapter 编译使用。
- `GraphBrowseFake` 能返回 query layout DTO。
- `GetLayoutCommunities` response 转换保持 layout version、community rows 和 edge rows。
- Neo4j adapter mapping 单测覆盖字段保真。

### 3.2 API 与 agent 回归

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

### 3.3 构建验证

命令：

```bash
go build ./cmd/server
```

结果：通过。

## 4. 冒烟验证

本轮未启动服务做人工 HTTP 冒烟。原因：变更为内部 Go DTO ownership 收口，且 API graph 测试覆盖 layout communities response contract。HTTP response shape 未改动。

## 5. 风险复核

| 风险 | 验证结论 |
| --- | --- |
| adapter mapping 漏字段 | 新增 `TestMapLayoutCommunitiesDataPreservesFields` 覆盖 layout version、community metrics、edge metrics |
| API response shape 变化 | `pkg/api/graph` 测试通过，`LayoutCommunitiesResponse` 未改 |
| package graph 被误迁移 | static search 确认 package DTO 仍保持原状，后续单独切片 |

## 6. 验证结论

本任务达到验收标准。GraphBrowse LayoutCommunities seam 已使用 query-owned DTO；Neo4j layout DTO 被限制在 Neo4j adapter mapping 层。API graph layout communities response 未发现回归。
