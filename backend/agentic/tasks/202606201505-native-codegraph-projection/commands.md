# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|---|---|---|---|
| 1 | `git branch --show-current` + `ls pkg/api/graph pkg/graph/neo4j` | 确认 worktree 分支与目录结构 | OK：`feat/native-codegraph-backend` |
| 2 | Read 02/03 + `code_graph.go`/`knowledge_facts.go`/`knowledge_graph.go`/`code_graph_builder.go`/`code_graph_types.go` | 读权威 spec 与现状取数链 | 掌握 typeOrder 偏置根因 |
| 3 | Read `domain_graph.go`/`symbols.go`/`map_geojson.go`(pkgColors/cache)/`service.go`(cache 基建) | 摸清三视图共享取数 + 地图缓存/色纪律 | OK |
| 4 | `grep IMPORTS / start_line / exported / CONTAINS / DEFINES`（writer + golang ir_converter + analysis） | 验证真实 Neo4j schema（**不假设**） | IMPORTS=Package→Package；symbol 经 `file`+`start_line` anchor；Package CONTAINS File/symbol，Struct DEFINES Method；symbol 有 `exported` 字段 |
| 5 | `grep spread/cohesion`（backend + cardsModel.ts）+ Read `cardsUaCodeAdapter.ts` | 定位"恒 0 spread"在前端、确认 S-2 透传边界 | 后端在 codeMeta 出 spread，前端 numProp 取；adapter 透传留 S-2 |
| 6 | `go build ./pkg/api/graph/... ./pkg/graph/neo4j/...`（基线） | 改前基线构建 | PASS |
| 7 | `go test ./pkg/api/graph/... ./pkg/graph/neo4j/...`（基线） | 改前基线单测 | PASS（两包 ok） |
| 8 | Write `pkg/graph/neo4j/code_display_projection.go` | 新 reader + 6 并行 Cypher + 纯采样/聚合/诊断函数 | 创建 |
| 9 | `go build ./pkg/graph/neo4j/...` | reader 编译 | PASS |
| 10 | Edit `code_graph_types.go` | DTO 加 dependencyEdges + diagnostics + budget/totals/count | OK |
| 11 | Edit `code_graph_builder.go`（imports/主函数/node/edges/依赖/诊断/色/度量） | 消费投影、归一聚合、色、度量、诊断 | OK |
| 12 | Edit `service.go`（struct + NewService + get/set helper） | codeGraph cache + singleflight | OK |
| 13 | Write `code_graph.go`（service+handler 重写） | 新 reader + cache + ETag/gzip + 304 | OK |
| 14 | `gofmt -w` + `go build ./pkg/api/graph/... ./pkg/graph/neo4j/...` | 编译 | PASS |
| 15 | `grep packageIDForGraphNode/normalizeRelType` + `go vet` | 确认删 isCardsUaContainmentRel 后无孤儿；vet | helper 仍被 domain/knowledge 用；vet 仅报旧测试签名 |
| 16 | Write `code_graph_test.go`（重写 builder 测试为投影合同） | 角色/归一/依赖/诊断/色断言 | OK |
| 17 | Write `code_display_projection_test.go`（纯函数单测） | under/over budget 采样 + import 聚合 | OK |
| 18 | `go test -count=1 ./pkg/api/graph/... ./pkg/graph/neo4j/...` | 全量单测 | PASS（两包 ok） |
| 19 | `go test -v -run 'CodeProjection|CardsUaCodeGraph' ...` | 确认新测试真跑非 skip | 3+4 全 PASS |
| 20 | `go test -run 'Knowledge|Domain' ./pkg/api/graph/...` + `git diff --stat`（取数文件） | KnowledgeGraph/DomainGraph 无回归证据 | PASS + 取数文件零改动 |
| 21 | `go vet` + `go build ./...` + `gofmt -l` | 全仓库构建 + vet + 格式 | 全 PASS / 干净 |
| 22 | `golangci-lint run`（含 `git stash` 跑基线） | 判定 CI 是否门禁 pre-existing | 基线 26 个 pre-existing → CI only-new 不门禁 |
| 23 | `golangci-lint run --new-from-rev=HEAD ...`（CI 等效） | 确认改动零新增告警 | **0 issues** |
| 24 | Edit 修 misspell（color/behavior）+ QF1003 tagged switch + rangeValCopy（index 化） | 清掉 lint 新增告警 | OK |
| 25 | Write 01-requirements / 04-verification / commands | 补 P 级落盘交付（02/03 已存在不覆盖） | 创建 |

备注：全程**未**跑 docker compose / 部署 / 重分析（按硬约束，live 验收主持）；**未** git push。
