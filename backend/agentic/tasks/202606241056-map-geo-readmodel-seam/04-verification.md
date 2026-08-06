# 验证记录：Map GeoJSON readmodel seam 收口

## 验证范围

本次验证覆盖 Map GeoJSON facts reader seam、生产 Neo4j Adapter、memstore fake、readmodel 装配，以及 Graph service 的 `GetMapGeoJSON` 路径。

## 静态复核

- 已复核 `pkg/api/graph/map_geojson.go` 不再直接调用：
  - `s.neo4jClient.LatestLayoutVersion`
  - `s.neo4jClient.ReadLayoutGeometry`
  - `s.neo4jClient.ReadProjectSymbols`
  - `s.neo4jClient.ReadProjectRelEdges`
  - `s.neo4jClient.ReadProjectMembership`
- 已复核新的调用路径集中在：
  - `query.MapGeoReader`
  - `neo4jstore.MapGeoAdapter`
  - `readmodel.Model.MapGeoReader`
  - `Service.mapGeoReader`

## 自动化验证

### 目标包测试

命令：

```bash
go test -count=1 ./pkg/graph/query/memstore ./pkg/graph/query/neo4jstore ./pkg/graph/readmodel ./pkg/api/graph ./pkg/api
```

结果：第一次失败，原因是 `map_geojson.go` 中仍需要 `layout` import，迁移时误删导致编译错误。修复 import 并重新 `gofmt` 后再次执行通过。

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

本切片没有启动 HTTP 服务和真实 Neo4j，因此未做浏览器或 HTTP 症状级验证。原因是改动目标是内部 readmodel seam 收口，HTTP contract、handler response shape、缓存头和前端行为未改；本次用 service path 测试覆盖 `GetMapGeoJSON` 经 fake `MapGeoReader` 产出 GeoJSON 的核心路径。

## 风险与遗留

- `MapGeoFacts` 暂时仍引用 `layout.Result` 与 `neo4jclient.ProjectSymbol` / `RelEdge` 等 DTO，这是分步迁移中的保守选择，避免一次性改动 `buildMapGeoJSON` 与相关测试。
- `neo4jstore.MapGeoAdapter` 保留旧语义：layout geometry 读取失败是 fatal，symbols / relEdges / membership 读取失败降级为空。
- 真实 Neo4j 查询性能未在本切片重新压测；并行读取仍保留在 Adapter 内部，理论性能特征与旧路径一致。
