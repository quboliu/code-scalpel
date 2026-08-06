# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `Read` code_display_projection.go / code_graph_builder.go | 阅读 reader + builder 现状 | 成功，定位 anchoring(:418) 与分组(:318-344) |
| 2 | `Read` map_geojson.go(:236-300) / cardsUaCodeAdapter.ts(:60-148) | 对标地图 ground-truth 与前端丢弃逻辑 | 成功，确认 `pkg := PackageID; if ""{ path.Dir(FileID)}` 与 unanchored_symbol 丢弃 |
| 3 | `Read` code_display_projection_test.go / symbols.go / client.go | 摸清测试结构、RelEdge、Node、mapNeo4jNode | 成功 |
| 4 | `docker ps` | 定位 neo4j 容器与端口 | codescalpel-neo4j bolt:7687 |
| 5 | cypher 只读：rust-tokio label/File props/Package-CONTAINS-File/File-DECLARES | 验证 rust 节点形状 | File.name=路径、file 空；Package-CONTAINS-File=0；File-DECLARES->symbol=3677 |
| 6 | cypher 只读：全项目 File 属性形状(file vs name) | 区分 Go-style 与 joern-style | go/ts file 属性满；py/rust/c/cpp file=0 name 满；java 无 File 节点 |
| 7 | cypher 只读：各语言 anchored / viaDeclares / viaNameMatch / viaFileMatch | 选 anchoring 方案 | Go/ts 只 fileMatch；joern 只 nameMatch；DECLARES 漏 ts(0)/cpp/go |
| 8 | cypher 只读：java label/anchored/Class props/Package-CONTAINS | java 特例判定 | 0 File 节点；Package-CONTAINS-Class；.class file 属性不可靠 |
| 9 | cypher 只读：py/cpp/c/rust Package-CONTAINS-File(direct) | 确认包层崩塌根因 | 全 0 |
| 10 | curl 只读 :8080 GET /graph/code（rust/cpp/py/java）| 坏状态 baseline | fileId 全 0、层全 0；py 被截断成 128 |
| 11 | curl 只读 :8080 GET /graph/code（go-dogfood/go-prom/ts-zod）| 健康 baseline（防回归）| fileId 全满、层 93/104/36 |
| 12 | `go build ./...` | 编译校验 | 见 04-verification |
| 13 | `go test ./pkg/graph/neo4j/... ./pkg/api/graph/...` | 单测 | 见 04-verification |

> 凭证说明：neo4j 口令为仓库 compose 既有配置；:8080 admin token 仅走 shell 变量，未 echo、未落盘。
> 所有 cypher / curl 均为只读，未跑任何 `docker compose` / 未部署。
