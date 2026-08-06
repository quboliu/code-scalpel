# 验证记录

已执行：

- `go test ./pkg/api/graph`：通过。
- `go test ./pkg/api/...`：通过。
- 结构检查：`map_geojson.go` / `map_symbol_layout.go` / `map_file_region.go` / `map_geojson_test.go` 中已无 `arrangeSymbolsByDegreeInProvince`、`arrangeSymbolsInProvince`、`radialLayoutCenter`、`centerOutCandidate`、`symbolSeedRect`、`roomRectsByFile` 等旧主链路入口。
- `newFileRouter` 只剩 `map_router.go` 自身和 `map_router_test.go` legacy 测试引用，不再被 graph map 主生成链路调用。

本轮未改前端代码，未做前端 smoke；live 部署验证留到分支合并或用户要求测试部署时执行。
