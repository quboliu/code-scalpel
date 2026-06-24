# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam / Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区与分支状态 | 成功，`main` 与 `origin/main` 同步 |
| 4 | `git log -6 --oneline --decorate` | 确认最近重构切片提交 | 成功 |
| 5 | `sed -n '1,80p' pkg/graph/query/map_geo.go && sed -n '1,90p' pkg/graph/query/neo4jstore/map_geo_adapter.go && sed -n '1,90p' pkg/graph/query/memstore/map_geo_fake.go` | 查看 MapGeoReader seam、adapter 和 fake 当前状态 | 成功 |
| 6 | `rg -n "ProjectSymbol|RelEdge|MapGeo|ReadProjectSymbols|ReadProjectRelEdges|buildMapGeoJSON|arrangeSymbols" pkg/api/graph pkg/graph/query pkg/graph/neo4j --glob '*.go'` | 搜索 Map Geo symbol/rel DTO 使用面 | 成功 |
| 7 | `sed -n '190,235p' pkg/api/graph/map_geojson.go && sed -n '1268,1305p' pkg/api/graph/map_geojson.go` | 查看 Map GeoJSON builder 签名和 buildRooms 入口 | 成功 |
| 8 | `sed -n '1,95p' pkg/api/graph/map_symbol_layout.go` | 查看 symbol layout 函数入参和字段使用 | 成功 |
| 9 | `sed -n '1,90p' pkg/graph/query/memstore/map_geo_fake_test.go && sed -n '1,120p' pkg/api/graph/map_geojson_test.go` | 查看 Map Geo fake 和 API 测试夹具 | 成功 |
| 10 | `sed -n '1,80p' pkg/graph/neo4j/symbols.go` | 确认 Neo4j ProjectSymbol 与 RelEdge 字段 | 成功 |
| 11 | `rg -n "csneo4j\\.ProjectSymbol|csneo4j\\.RelEdge|neo4jclient\\.ProjectSymbol|neo4jclient\\.RelEdge|\\.SrcID|\\.DstID|\\.RelType" pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go pkg/graph/query/map_geo.go pkg/graph/query/neo4jstore/map_geo_adapter.go pkg/graph/query/neo4jstore/map_geo_adapter_test.go --glob '*.go'` | 定位需要迁移的旧 DTO 和旧字段访问 | 成功 |
| 12 | `sed -n '1300,1395p' pkg/api/graph/map_geojson.go` | 查看 buildRooms 内 relation edge 分流和 symbol feature 生成 | 成功 |
| 13 | `sed -n '1395,1490p' pkg/api/graph/map_geojson.go` | 查看 intra/cross relation edge feature 生成 | 成功 |
| 14 | `sed -n '1,80p' pkg/graph/query/neo4jstore/map_geo_adapter_test.go` | 查看 adapter 测试 | 成功 |
| 15 | `date +%Y%m%d%H%M` | 生成 task id 时间前缀 | 成功，输出 `202606241550` |
| 16 | `mkdir -p agentic/tasks/202606241550-map-geo-dto-ownership` | 创建任务文档目录 | 成功 |
| 17 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 18 | `sed -n '1,36p' pkg/api/graph/map_geojson.go && sed -n '1,35p' pkg/api/graph/map_symbol_layout.go` | 查看 API Map GeoJSON 与 symbol layout import | 成功 |
| 19 | `apply_patch` | 新增 query Map Geo symbol/edge DTO，修改 adapter、Map GeoJSON builder 和 symbol layout | 成功 |
| 20 | `perl -0pi -e ... pkg/api/graph/map_geojson_test.go` | 机械替换 Map GeoJSON 测试中的 Neo4j symbol/rel DTO 为 query DTO，并改字段名 | 成功 |
| 21 | `apply_patch` | 更新 adapter 测试并新增 symbol/edge 字段保持测试 | 成功 |
| 22 | `gofmt -w pkg/graph/query/map_geo.go pkg/graph/query/neo4jstore/map_geo_adapter.go pkg/graph/query/neo4jstore/map_geo_adapter_test.go pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go` | 格式化 Go 文件 | 成功 |
| 23 | `rg -n "csneo4j\\.ProjectSymbol|csneo4j\\.RelEdge|neo4jclient\\.ProjectSymbol|neo4jclient\\.RelEdge|\\.SrcID|\\.DstID|\\.RelType" pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go pkg/graph/query/map_geo.go pkg/graph/query/neo4jstore/map_geo_adapter.go pkg/graph/query/neo4jstore/map_geo_adapter_test.go --glob '*.go'` | 检查 Map Geo 旧 DTO 与旧字段残留 | 成功，只剩 `neo4jstore` 映射与映射测试 |
| 24 | `rg -n "pkg/graph/neo4j|neo4jclient|csneo4j" pkg/graph/query/map_geo.go pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go --glob '*.go'` | 检查 API/query 调用层是否仍 import Neo4j symbol/rel DTO | 成功，命中项仅为测试数据字符串和注释示例 |
| 25 | `rg -n "ProjectSymbol|SymbolRelationEdge|RelEdge|ReadProjectSymbols|ReadProjectRelEdges" pkg/graph/query pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go --glob '*.go'` | 查看 Map Geo DTO 使用面 | 成功 |
| 26 | `git diff -- pkg/graph/query/map_geo.go pkg/graph/query/neo4jstore/map_geo_adapter.go pkg/graph/query/neo4jstore/map_geo_adapter_test.go pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go` | 审查核心代码 diff | 成功 |
| 27 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行目标测试 | 成功 |
| 28 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行较宽 API/agent 回归测试 | 成功 |
| 29 | `go build ./cmd/server` | 构建 server | 成功 |
| 30 | `git diff --check` | 检查 whitespace error | 成功 |
| 31 | `rg -n "csneo4j\\.ProjectSymbol|csneo4j\\.RelEdge|neo4jclient\\.ProjectSymbol|neo4jclient\\.RelEdge|\\.SrcID|\\.DstID|\\.RelType" pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go pkg/graph/query/map_geo.go pkg/graph/query/neo4jstore/map_geo_adapter.go pkg/graph/query/neo4jstore/map_geo_adapter_test.go --glob '*.go'` | 文档补齐前再次确认旧 DTO 留存位置 | 成功，只剩 `neo4jstore` 映射与映射测试 |
| 32 | `rg -n "pkg/graph/neo4j|neo4jclient|csneo4j" pkg/graph/query/map_geo.go pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go --glob '*.go'` | 文档补齐前再次确认 API/query 调用层无 Neo4j import | 成功，命中项仅为测试数据字符串和注释示例 |
| 33 | `git status --short && git diff --stat` | 查看当前工作区文件列表与 diff 规模 | 成功 |
| 34 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补充 commands 记录 | 成功 |
| 35 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | compaction 后重新读取架构优化 skill 规则 | 成功 |
| 36 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | compaction 后重新读取 Module / Interface / Seam / Adapter 术语规则 | 成功 |
| 37 | `git status --short --branch` / `git diff --stat` / `git diff --check` | 提交前复核分支、diff 规模和 whitespace error | 成功，工作区仅包含本切片文件；`git diff --check` 通过 |
| 38 | `rg -n "csneo4j\\.ProjectSymbol|csneo4j\\.RelEdge|neo4jclient\\.ProjectSymbol|neo4jclient\\.RelEdge|\\.SrcID|\\.DstID|\\.RelType" pkg/api/graph/map_geojson.go pkg/api/graph/map_symbol_layout.go pkg/api/graph/map_geojson_test.go pkg/graph/query/map_geo.go pkg/graph/query/neo4jstore/map_geo_adapter.go pkg/graph/query/neo4jstore/map_geo_adapter_test.go --glob '*.go'` | 提交前确认旧 DTO 与旧字段残留位置 | 成功，只剩 `neo4jstore` 映射与映射测试 |
| 39 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | compaction 后再次运行目标测试 | 成功 |
