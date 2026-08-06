# 验证说明

## 静态检查

- `rg -n "csneo4j\\.ProjectSymbol|csneo4j\\.RelEdge|neo4jclient\\.ProjectSymbol|neo4jclient\\.RelEdge|\\.SrcID|\\.DstID|\\.RelType" pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go pkg/graph/query/map_geo.go pkg/graph/query/neo4jstore/map_geo_adapter.go pkg/graph/query/neo4jstore/map_geo_adapter_test.go --glob '*.go'`
  - 结果：Neo4j symbol/rel DTO 只保留在 `pkg/graph/query/neo4jstore` adapter 映射和映射测试内。
- `rg -n "pkg/graph/neo4j|neo4jclient|csneo4j" pkg/graph/query/map_geo.go pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go --glob '*.go'`
  - 结果：API / query seam 不再 import Neo4j symbol/rel DTO；命中的 `pkg/graph/neo4j` 仅是测试数据中的包路径字符串和注释示例。
- `git diff --check`
  - 结果：通过，无 whitespace error。

## 自动化测试

- `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel`
  - 结果：通过。
- `go test -count=1 ./pkg/api/... ./pkg/agent/...`
  - 结果：通过。

## 构建验证

- `go build ./cmd/server`
  - 结果：通过。

## 未执行项

- 未执行前端冒烟；本轮是内部 Go readmodel seam、builder 入参和测试夹具改动，不改变 GeoJSON schema 或前端交互。
- 未执行 Neo4j 集成栈；本轮没有改 Neo4j symbol/rel 查询，只新增 adapter 字段映射，并用 adapter 单测覆盖字段保持。

## 后续观察

Map GeoReader 的 symbol/rel DTO ownership 已收口。后续可继续用宽搜索检查其他 query seams 是否仍暴露 Neo4j DTO，例如 MapGeo 之外的 graph analysis 或 map layout 辅助路径。
