# 验证记录：Graph browse readmodel seam 收口

## 验证范围

本次验证覆盖 legacy graph browse 四个读取路径：

- `GetProjectGraph`
- `GetLayoutCommunities`
- `GetPackageGraph`
- `GetPackageStructure`

验证内容包括 `query.GraphBrowseReader` seam、生产 Neo4j Adapter、memstore fake、readmodel 装配，以及 Graph service 使用 fake reader 的 service path。

## 静态复核

- 已复核 `pkg/api/graph/service.go` 中四个 browse 方法不再直接调用：
  - `s.neo4jClient.GetProjectGraph`
  - `s.neo4jClient.GetLayoutCommunities`
  - `s.neo4jClient.GetPackageGraph`
  - `s.neo4jClient.GetPackageStructure`
- 已复核新的调用路径集中在：
  - `query.GraphBrowseReader`
  - `neo4jstore.GraphBrowseAdapter`
  - `readmodel.Model.GraphBrowseReader`
  - `Service.browseReader`
- 已复核 project graph cache key、metrics、layout graph version、package DTO mapping 均保留在 service 层。

## 自动化验证

### 目标包测试

命令：

```bash
go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api
```

结果：通过。

### 扩展包测试

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel
```

结果：通过。

### 服务入口构建

命令：

```bash
go build -o /tmp/code-scalpel-server ./cmd/server
```

结果：通过。

### cmd 全量构建

命令：

```bash
go build ./cmd/...
```

结果：通过。

### 差异格式检查

命令：

```bash
git diff --check
```

结果：通过。

## 症状级验证说明

本切片没有启动 HTTP 服务和真实 Neo4j，因此未做 live HTTP 症状级验证。原因是改动目标是内部 readmodel seam 收口，handler route、query 参数、HTTP status、cache key 与 JSON DTO shape 未改变；本次用 service path 测试覆盖四个方法经 fake `GraphBrowseReader` 的核心路径。

## 风险与遗留

- `GraphBrowseReader` 暂时仍返回 `neo4j` DTO，DTO 归属后续需要独立清理。
- `GetProjectInsights` 与 insight drilldown 仍存在 Neo4j 直连。
- QA schema fallback / QA graph enrichment 仍存在 Neo4j 直连。
