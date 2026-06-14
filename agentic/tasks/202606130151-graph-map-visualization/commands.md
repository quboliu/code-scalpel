# commands.md — S1 后端地基实施记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep / Read 现状代码（pkg/graph/layout, neo4j/layout.go, config, worker） | S1 改造点勘察 | 完成，产出 02-current-state.md |
| 2 | `go build ./pkg/graph/layout/` | 编译 layout 包（增量验证） | 多轮：先报 undefined fileGroup/localComm/EdgeCount，修复后通过 |
| 3 | `go vet ./pkg/graph/layout/` | 静态检查 | 通过 |
| 4 | `go test ./pkg/graph/layout/` | layout 单测（确定性 + 新增契约/路由/版本） | 通过（先修旧 threshold 测试为 D9 新语义、squarify 不重叠 bug、社区 shelf-pack 替换 treemap） |
| 5 | `go test -race ./pkg/graph/layout/` | 竞态检测 | 通过 |
| 6 | `go test -bench=BenchmarkComputeSynthetic1e4/1e5 -benchtime=1x` | 成本基线（三高意识） | 10k/30k=48ms；100k/300k=288ms，远低于 redis 5min 预算 |
| 7 | `go build ./...` | 全仓编译（含 neo4j 持久化 + config + 两处 wiring） | 通过 |
| 8 | `go test ./pkg/worker/ ./pkg/api/graph/ ./pkg/graph/...` | 回归 | 全绿 |
| 9 | `go test ./tests/graphtest/ -run TestLayoutContract` | graphtest 契约（D10 道路零穿楼/节点零重叠 fail-closed） | 通过 |
| 10 | `gofmt -w` + `golangci-lint run`（layout/neo4j/graphtest） | 格式 + lint（gocritic performance 在 CI 启用） | 修掉 rangeValCopy×7 + ineffassign×1；仅剩 main 既有死代码 toInt64（非本次引入） |

## S2 瓦片产线 + 分发 API

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| S2-1 | `protoc --go_out=. --go_opt=module=... -I proto proto/map/v1/tile.proto` | 生成 map tile proto（无 buf，沿用 protoc 管线） | 通过，产出 proto/map/v1/tile.pb.go |
| S2-2 | `go build ./...` | 全仓编译（含 maptile 包 + models + 两处 wiring + AutoMigrate） | 通过 |
| S2-3 | `go vet ./pkg/graph/... ./pkg/api/graph/... ./internal/models/... ./proto/map/...` | 静态检查 | 通过 |
| S2-4 | `go test ./pkg/graph/maptile/` | 瓦片产线单测（manifest/tiles 内容、确定性、街道零穿楼契约、store 原子切版本 + 旧版回收） | 通过 |
| S2-5 | `go test ./pkg/graph/layout/` | 债 1 几何复用 merge + 债 2 街道避让 + 负向契约 | 通过 |
| S2-6 | `go test ./pkg/api/graph/` | API 测试（manifest/tiles 鉴权、404、ETag/304、坏参 400、非 owner 403） | 通过 |
| S2-7 | `go test ./pkg/graph/... ./pkg/api/graph/... ./tests/graphtest/` | 回归 | 全绿 |
| S3-1 | `npm install @deck.gl/core@^9 @deck.gl/layers@^9 @deck.gl/react@^9 protobufjs@^7` | 装渲染器 + proto 解码依赖（先误装 deck.gl 伞包含 esri/arcgis，改装 scoped 精简） | 成功（@deck.gl/* 9.3.4 / protobufjs 7.6.4） |
| S3-2 | `npm install -D protobufjs-cli@^1` | proto 静态代码生成工具（v2 要求 protobufjs 8，降到 v1 匹配 v7） | 成功（1.3.3） |
| S3-3 | `pbjs -t static-module -w es6 -o src/lib/map/proto/tile.js ../../proto/map/v1/tile.proto` + `pbts -o tile.d.ts` | 从 tile.proto 生成静态解码模块 + d.ts | 成功 |
| S3-4 | `npx vitest run src/__tests__/graph-map` | LOD/cells/tileCache/decode+aggregate 单测 | 18 passed |
| S3-5 | `npm run build` | 生产构建（eslint + tsc + webpack） | ✓ Compiled successfully，新路由 /codesets/[id]/graph/map 1.47 kB |

## 修复三问题（router/cartogram）— Opus 实施

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| F1 | go test -run TestTrunkRoutingStaysOrthogonalAtScale | 问题一回归测试（红） | 红：fallback=40 res=144 |
| F2 | go test 同上 | 修复后（绿） | 绿 |
| F3 | go test -bench BenchmarkRouteTrunksAtScale | 路由性能 | 306社区60干道 9.67ms/op 793k格 res64 |
| F4 | go test -race ./pkg/graph/layout/ | 竞态 | ok |
| F5 | go test ./pkg/graph/... | maptile 街道契约回归 | 发现 block 缩放使 street A* 在 res=32 over-block 失败→兜底穿楼 |
| F6 | newGrid 各 res/inset 实测 | 定位 | res32+inset0=0pts(失败) res32+insetHalf=52pts(成功) |
| F7 | go test -race ./pkg/graph/layout ./pkg/graph/maptile | 修复后竞态+契约 | ok |

## S4 街道产线性能回归修复（Build 8min→deadline / 12.97s）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| S4-1 | Read builder.go/street.go/router.go/neo4j layout.go/validate.go/tests | 现状勘察根因链 | 完成，确认 Build 零 ctx + 街道 A* 无 cap + 串行 |
| S4-2 | go test -run TestZZBefore（一次性基线，live 量级 fixture） | 复现慢（RED） | 40×40×4=20社区3200块 16.45s；60×70×4=30社区8400块 **56.05s** |
| S4-3 | 实施 A* maxExpansions cap（C）+ newGridCapped hardCap（D） | router.go/street.go | 完成 |
| S4-4 | 实施 ctx 全程贯穿（A）+ 按对并行 worker pool（B）+ BuildStats（F） | builder.go | 完成 |
| S4-5 | produceTiles WithoutCancel+10min 独立预算（E）+ 可观测日志 | neo4j/layout.go | 完成 |
| S4-6 | go build ./... ; go vet ./pkg/graph/... | 编译/静态 | 通过 |
| S4-7 | go test ./pkg/graph/maptile -run Perf/Cancel/Deterministic/Contract -v | 性能门禁+取消+确定性+契约 | **12.97s<30s**；pre-cancel 21µs / mid-flight deadline 1.97ms 返回 error；确定性+零穿楼绿 |
| S4-8 | go test -race ./pkg/graph/maptile ./pkg/graph/layout（全量+live build） | 竞态 | 无 DATA RACE；perf 门禁加 //go:build race 跳过 |
| S4-9 | go test TestBuildDeterministic -count=10 -cpu 1,4,8 | 并行确定性硬化 | 全绿 |
| S4-10 | go test ./pkg/api/graph ; go build ./... | 下游消费方零破坏 | 通过 |
| R1-1 | `protoc --go_out=. --go_opt=module=... -I proto proto/maplayout/v1/layout.proto` | 生成 ELK 布局子进程 proto（LayoutRequest/Response） | 通过，产出 layout.pb.go |
| R1-2 | `npm install && npm run build`（deployments/docker/layout-elk） | 装 elkjs+protobufjs+tsc 并编译 Node ELK CLI | 通过 |
| R1-3 | `node test/smoke.js`（layout-elk） | ELK CLI 小图冒烟：非重叠+正交+容器包含+确定性 | 通过：2 容器 7 节点 5 边(1 跨区) 字节级确定 |
| R1-4 | `go build ./...` | 全仓编译（types/compose/validate 重构 + elk 客户端 + neo4j/maptile/wiring） | 通过 |
| R1-5 | `go test ./pkg/graph/layout/` | layout 编排单测（fake gridLayouter，确定性/增量档/合并复用） | 通过 |
| R1-6 | `go test ./pkg/graph/layout/elk/ -count=10` | ELK 真实 CLI 集成单测：契约+确定性+ctx 取消 | 通过 8.6s |
| R1-7 | `go test TestELKLayoutDogfoodScale -timeout 600s -v` | dogfood 量级布局耗时门禁(<5min) | **5.9s**：42.3k 节点/150 社区/21k 边路由 |
| R1-8 | `go test ./pkg/graph/maptile ./tests/graphtest` | 下游消费方迁移到位（EdgeRoutes 分流瓦片 + 契约） | 通过 |
| R1-9 | `go vet ./pkg/graph/... ./pkg/api/... ./internal/config/... ./cmd/worker/...` | 静态检查 | 通过 |
| R1-10 | 4 worker Dockerfile + Dockerfile.worker 加 elk-builder 阶段 | 每个 worker 镜像内置 node+ELK CLI（layout 在每个 worker 跑） | 完成（未 docker build，live 由 Fable 验） |
| RA-1 | grep/Read 勘察 job 队列、worker 主循环、graph service/handler/router、artifact status、前端 page/api | 方案二（手动重建布局异步化）现状分析 | 完成：language worker 按 language Dequeue（忽略 priority），每个 worker 都注入 layoutPrecomputer，部署有 go worker；artifact status 靠版本对比报 generating |
| RA-2 | `go build ./...` | 全仓编译（models+worker+graph service/handler+router+artifact status） | 通过 |
| RA-3 | `gofmt -w pkg/worker/layout_rebuild_test.go pkg/api/graph/service.go` | 格式化 | 通过 |
| RA-4 | `go vet ./pkg/worker/... ./pkg/api/graph/... ./pkg/api/artifact/... ./internal/models/...` | 静态检查 | 通过 |
| RA-5 | `go test ./pkg/worker/ -run 'LayoutRebuild\|PostSuccessHook' -v` | worker layout_rebuild 分支 + 后置钩子防重单测 | 5/5 PASS |
| RA-6 | `go test ./pkg/api/graph/ -run RebuildProjectLayout -v` | server 入队 + owner + in-flight 拒绝 + 无分析 409 单测 | 7/7 PASS |
| RA-7 | `go test ./pkg/api/... ./pkg/worker/... ./internal/models/... ./pkg/queue/...` | 回归 | 全绿，无 FAIL |
| RA-8 | `npm run build`（web/app） | 前端 build（轮询复用既有 React Query 模式，无 FE 代码改动） | 通过 |
| R2-1 | Read tile.proto/builder.go/tileset.go/neo4j layout.go/types.go/compose.go/elk client/前端 lib | 现状勘察：R1 EdgeRoutes→瓦片映射 + 前端消费链 | 完成，确认 RoadColumns/TrunkLine 临时态 + layers.ts 读 lowClarity/aggregate |
| R2-2 | grep MapGraphView fetchTiles/grids/lowClarity | 确认前端只取 z2 瓦片、社区走 manifest 低清层 | LOD1 社区瓦片实为死代码（可退役） |
| R2-3 | `protoc --go_out=. --go_opt=module=... -I proto proto/map/v1/tile.proto` | 重生 tile.pb.go（CardColumns/EdgeColumns/ContainerColumns，退役 NodeColumns/RoadColumns/TrunkLine） | 通过 |
| R2-4 | 重写 builder.go/tileset.go + 改 neo4j/layout.go 日志字段 | produceTiles 按 LOD 切分蓝图要素，直接消费 Result.EdgeRoutes | 完成 |
| R2-5 | 改 builder_test/builder_perf_test/store_test/map_tiles_test | 新增 LOD 切分对账/社区间边/标签分档/卡片边一等字段断言 | 完成 |
| R2-6 | `go build ./... ; go vet ./pkg/graph/maptile ./pkg/graph/neo4j ./pkg/api/graph ./proto/map` | 全仓编译 + 静态检查 | 通过 |
| R2-7 | `go test ./pkg/graph/maptile ./pkg/api/graph -short` | 瓦片产线 + API 单测 | 通过（8 maptile build 测试全绿） |
| R2-8 | `go test ./pkg/graph/maptile -run TestBuildPerfLiveScale -v` | 性能门禁 live 量级 | **316ms<30s**；79830 区内边 / 29 社区间边 / bucket 29ms |
| R2-9 | `go test -race ./pkg/graph/maptile` | 竞态 | 无 DATA RACE（3.4s） |
| R2-10 | `pbjs -t static-module -w es6 -o src/lib/map/proto/tile.js ../../proto/map/v1/tile.proto` + `pbts` | 重生前端 proto 静态模块 + d.ts | 通过（168 处新消息符号） |
| R2-11 | 重写 decode.ts/types.ts + 机械改 aggregate.ts/MapGraphView | 解出一等字段成 typed array；低清层适配 layers.ts 兼容视图（不改 layers.ts） | 完成 |
| R2-12 | 重写 src/__tests__/graph-map/decode.test.ts | decode 契约对齐新 schema + aggregate 形状不变断言 | — |
| R2-13 | `npx vitest run src/__tests__/graph-map/decode.test.ts` | 前端 decode 契约测试 | 通过 2 passed |
| R2-14 | `cd web/app && npm run build` | Next.js 生产构建（tsc 跨 decode/aggregate/layers/types 类型检查） | 通过（exit 0） |
| R3-1 | Read map.png/map2/map3/map4.png（参考图）+ 03-design 第五节 + 05-delivery-r2「留给 R3 的渲染对接」 | 内化「建筑蓝图」5 要素 + R2 一等字段画法清单 | 完成 |
| R3-2 | Read _map/lib/{layers,types,decode,aggregate,colors,lod}.ts + MapGraphView.tsx | 现状勘察渲染链 + 兼容视图位置 | 完成，确认 trunks/aggregateRoads/communityX 兼容视图待删 |
| R3-3 | `node -e` 查 @deck.gl/extensions、layers 导出 | 确认 CollisionFilterExtension/PathStyleExtension/IconLayer/SolidPolygonLayer 可用 | worktree 缺 node_modules → 先装 |
| R3-4 | 改 package.json 加 `@deck.gl/extensions ^9.3.4` + `npm install` | 引入虚线（PathStyleExtension）+ 标签碰撞（CollisionFilterExtension）扩展 | exit 0 |
| R3-5 | `npx tsc --noEmit`（改前基线） | 量基线类型错误 | 1 处既存（tileCache.test.ts 旧瓦片 shape 缺 kind） |
| R3-6 | 新增 colors.ts（调色板）+ geometry.ts（圆角矩形/圆角折线/图标图集） | 集中配色 + 圆角阴影几何 + 4 朝向箭头精灵 | 完成 |
| R3-7 | 重写 aggregate.ts（CardAgg/EdgeAgg/EdgeLabelAgg + WeakMap 按瓦片缓存几何） | 消费一等字段、退役 FileBlockSet/RoadSet/aggregateRoads | 完成 |
| R3-8 | 重写 layers.ts（容器圆角块+tab / 卡片阴影+白卡+标题副标题角标 / 正交圆角箭头边+虚线 / 边文案 / 碰撞） | deck.gl 蓝图样式层全套 | 完成 |
| R3-9 | 改 types.ts/decode.ts（删 AggEdge + communityX/trunks 兼容别名）+ MapGraphView 接线 | 退役 R2 兼容视图、一等列式直消费 | 完成 |
| R3-10 | 改 decode.test.ts（断言一等聚合）+ tileCache.test.ts（修旧 shape→cards/edges/kind） | 测试对齐 R3 | 完成 |
| R3-11 | `npx tsc --noEmit -p tsconfig.json` | 全量类型检查 | 0 error |
| R3-12 | `npx vitest run src/__tests__/graph-map` | 地图前端单测（cells/lod/tileCache/decode） | 18 passed |
| R3-13 | `cd web/app && npm run build` | Next.js 生产构建（Compiled successfully + 类型/lint） | 通过（exit 0，graph/map 路由 1.47kB/93kB） |
| R3-14 | `npx vitest run`（全量） | 前端全量回归 | 172 passed（30 files） |
| M1-1 | Read ADR 0023 / layout types.go/compose.go/version.go / neo4j layout.go / elk client.go+index.ts / proto / maptile builder / 各 fake / cmd worker / config | 现状摸底（布局管线 + ELK 接线 + 下游契约） | 完成 |
| M1-2 | grep elk/maplayout/Layouter/WithLayouter 引用 + protoc 可用性 + dogfood 规模 | 确定改动面（5 Dockerfile + config + worker；490 文件/82 包） | 完成 |
| M1-3 | 重写 layout types.go（ForceGraph/ForceLayout 接口 + Compute 主流程）+ compose.go（buildFileGraph/mapForceLayout）+ pack.go（去重叠打包+压实）+ validate.go（M1 契约） | 力导向+聚类布局核心 | 完成 |
| M1-4 | 改两处 fake（grid_layouter_test.go / layouttest/grid.go）为新接口 | 单测脱离真实 CLI 跑确定性逻辑 | 完成 |
| M1-5 | 新建 forcemap/client.go（JSON 子进程客户端） | layout.Layouter 实现 | 完成 |
| M1-6 | 新建 layout-forcemap/index.js（ngraph.forcelayout 微观+宏观）+ package.json + test/smoke.js + .dockerignore | Node 力导向 CLI | 完成 |
| M1-7 | `git rm -r elk/ proto/maplayout/ layout-elk/` | 撤 ELK | 完成 |
| M1-8 | 改 config.go（LayoutForcemap*）+ cmd/worker/main.go（forcemaplayout.New）+ 5 worker Dockerfile（python 逐行替换） | 接线换力导向 | 完成 |
| M1-9 | `go build ./...` | 整模块编译 | exit 0 |
| M1-10 | `go test -count=2 ./pkg/graph/layout/... ./pkg/graph/maptile/... ./tests/graphtest/...` | 单测 + 契约 + 确定性 | 全 ok |
| M1-11 | `npm install` + `node test/smoke.js`（layout-forcemap） | 装 ngraph + Node 确定性 smoke | smoke OK / lockfile 生成 |
| M1-12 | 新建 skeleton/skeleton_test.go（dogfood 文件图 + 真实 CLI + stdlib PNG + 自检） | M1 验收门骨架 | 完成 |
| M1-13 | 跑 TestSkeleton 生成 skeleton.png（初版链边）| 自检：区 184 过碎 | 改进（改星形内聚边） |
| M1-14 | 改 dogfood 包内星形边 + 重跑骨架 | 区 65（几十级，标签=包名） | 完成 |
| M1-15 | 修 JS 宏观（孤立社区挂 hub + 铺开物理 + 中位 NN 缩放）；修 index.js NUL 损坏（重写） | 修离群点甩飞 / 文件损坏 | 完成 |
| M1-16 | 加 pack.go 压实（朝质心收拢）+ 骨架绘制居中 + 边调淡 + hull 加深 | 填空隙、世界 78k→16k、城区凸显 | 完成 |
| M1-17 | 删 types.go 孤立 containsString；`go vet` | CI unused lint 清理 | vet exit 0 |
| M1-18 | 重跑 TestSkeleton + 看 PNG 判定 | 骨架=合理城市地图（彩色城区分离+道路+有界） | 通过验收门 |

## 文件级粒度修复（fix-file-grain）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| FG-1 | grep readLayoutNodesPage/ForEachNode 调用方 | 确认 reader 仅 layoutProvider 用 | 仅 layout 用 |
| FG-2 | Explore 取证 Neo4j schema（File/符号 file 属性、CONTAINS/DECLARES/DEFINES、Package id） | 定符号→文件归属策略 | File/符号均带 file；有结构边 |
| FG-3 | 改 compose.go buildFileGraph（楼=File + 符号归属 + 边上卷）+ types.go 接线 | 文件级粒度根因修复 | go build 全绿 |
| FG-4 | `go test ./pkg/graph/layout/ ./pkg/graph/maptile/ ./tests/graphtest/` | 回归 | maptile/graphtest 绿；2 增量测试需改 fixture |
| FG-5 | 改 layout_test.go 两处增量 fixture（裸 Function→File 节点） | 楼=File 模型对齐 | 全绿 |
| FG-6 | 新增 TestComputeFileGrainExcludesSymbols（真实型 fixture） | bug 复现+修复门 | green：file=450 symbol=0 区=150 世界 11992x10729 |
| FG-7 | `git stash` + 临时 TestZZOldReproSymbolExplosion 跑旧 Compute | red-on-old 取证 | 旧码：symbol(level3)=900 区=600 → 确认复现 |
| FG-8 | 删临时文件 + `git stash pop` | 恢复新码 | symbolFile 计数=7，恢复 |
| FG-9 | 改 neo4j/client.go GetProjectGraph 各 UNION 补 AND NOT n:Deleted | item 4：stale Deleted layout_x | go build 绿 |
| FG-10 | 改 skeleton_test.go：buildDogfoodGraph 注入符号(空 file+DECLARES)+5 Deleted + level 分布自检 + 无 level3/Deleted 断言 | 真实型骨架验收 | 编译绿 |
| FG-11 | `npm install`（layout-forcemap，装 ngraph） | 真实 forcemap CLI 依赖 | added 5 packages |
| FG-12 | 跑 TestSkeleton 重生成 skeleton.png（真实 CLI，含符号+Deleted） | 真实型骨架 | PASS：世界 16682x21838 区 65 file=519 symbol=0 标签=包名 重叠 0 |
| FG-13 | `go build ./...` + `go vet` + `go test`（layout/maptile/neo4j/api/graph/graphtest） | 全量回归 | 全绿 |
| M2-1 | Read ADR 0023 + map.png + skeleton.png + types.go + layout.go + map_tiles.go + service.go + handler.go | M2 现状取证 | 固化 schema/鉴权/路由/前端 deck 路径摸清 |
| M2-2 | Explore（frontend graph/map deck.gl 路径全图） | 定退役范围 | deck 仅 graph/map；protobufjs 仅 map 瓦片 |
| M2-3 | `git -C <worktree> branch -m feat/graph-map-m2-maplibre`（修正误建在 shared 的分支） | 分支拓扑 | shared=main，worktree=feat 分支 |
| M2-4 | 改 layout.go：抽 readLayoutByVersion + 加公有 ReadLayoutGeometry | GeoJSON 几何读取源（复用零重复） | go build 绿 |
| M2-5 | 新增 map_geojson.go（service + handler + 投影 + buildMapGeoJSON）+ handler.go 注册路由 | 后端 GeoJSON 端点 | gofmt + go build 绿 |
| M2-6 | 新增 map_geojson_test.go + `go test -run 'MapGeoJSON|Projection|DominantPackage'` | 契约/投影/主导包单测 | ok |
| M2-7 | `go build ./...` + `go vet ./pkg/api/graph/... ./pkg/graph/neo4j/...` | 后端回归 | exit 0 |
| M2-8 | 新增前端 geojsonApi.ts + style.ts + MapLibreView.tsx + 改 page.tsx | MapLibre 渲染（取代 deck） | 见 M2-11 |
| M2-9 | `git rm` deck 渲染器/lib/hooks/4 测试 + src/lib/map/proto | 退役 deck + 死 proto | 删除完成 |
| M2-10 | 改 package.json：+maplibre-gl，−@deck.gl/*、−protobufjs(-cli) + `npm install` | 依赖换代 | maplibre 5.24.0 入、deck prune、@types/geojson 在 |
| M2-11 | `npm run build`（next build） | 前端构建 | exit 0，map 路由编译 |
| M2-12 | `npm test`（vitest run） | 前端测试回归 | 26 文件 154 测试全绿 |
| M2-13 | `npm run lint` | 前端 lint | exit 0（新文件零告警） |
| M2-14 | `go test ./pkg/graph/neo4j/... ./pkg/api/graph/... ./pkg/graph/layout/...` + `go build ./cmd/...` | 后端全量回归 | 全绿 |
| M2-15 | `curl -I demotiles font Noto Sans Regular/Bold` | glyphs 默认源 + CORS 验证 | HTTP 200 + `access-control-allow-origin: *` |

## M3 道路层（边 → 地图路网；M3-A 三级骨架 + M3-B Gabriel 走廊）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| M3-1 | Read map_geojson.go / style.ts / layout.go / compose.go / types.go | 现状分析（边全链路） | 确认读时已具派生路网全数据 |
| M3-2 | Edit map_geojson.go：buildRoadNetwork(M3-A 三段式) + rectExit + weightTier | 读时派生三级路网 | `go build ./pkg/api/graph/` exit 0 |
| M3-3 | Edit map_geojson_test.go：契约改判 3 边 + TestBuildRoadNetwork | 纯函数单测 | 全绿 |
| M3-4 | Edit style.ts：单 edge 层 → road-highway/street/local + tierWidth | 前端三级 LOD 渲染 | tsc exit 0 |
| M3-5 | `up -d --build server frontend`（read-time，不重跑 worker） | 部署 M3-A | exit 0 |
| M3-6 | curl geojson + frontend-verify 截图 | M3-A live 验 | 发现干道穿城 + 世界视图交叉（2 缺陷） |
| M3-7 | Edit map_geojson.go：buildRoadNetwork 改 Gabriel 骨架 + backbone/dijkstra/reconstruct | M3-B 走廊路由 | `go build`/`go vet` exit 0 |
| M3-8 | Edit map_geojson_test.go：+TestBackboneGabrielCorridor（平面性+走廊） | M3-B 核心单测 | 全绿 |
| M3-9 | Edit style.ts：干道 casing + 中性路色 ROAD_HIGHWAY | 高速地图观感 | tsc exit 0 |
| M3-10 | `up -d --build server frontend` | 部署 M3-B | exit 0 |
| M3-11 | curl geojson | M3-B 后端验 | highways 241(全2点) widthTier 1..6、street 均13.2点、1.2MB |
| M3-12 | frontend-verify：M3b-世界视图/中景/拉近1·2 截图 | M3-B live 验 | 平面 mesh 无穿城、层级清晰、bundling 明显、console 0 |

## 布局深化 · B1 包内递归骨架走廊（read-time）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| B1-1 | grep layout.Node/Entity start_line/FileWidth | A1/B1 feasibility | Entity 有 start/end_line；Node 无；楼统一 220×96 |
| B1-2 | Edit map_geojson.go：backbone 抽 newBackbone/rectsToBackbone + buildFileBackbones + routeAlongBackbone/pathDirected | 复用骨架到文件级 | go build/vet exit 0 |
| B1-3 | Edit map_geojson.go：local 边沿社区文件骨架走廊路由 | B1 包内走廊 | — |
| B1-4 | Edit map_geojson_test.go：+TestIntraPackageBackboneRouting | B1 单测 | 全绿 |
| B1-5 | `up -d --build server` | 部署 B1 | exit 0 |
| B1-6 | curl geojson 统计 local 点数 | B1 后端验 | 601/601 走廊路由(均5.9点/最大14/零直线) |
| B1-7 | frontend-verify：B1-中景/包内 截图 | B1 live | console 0；大包效果明显、小包(117个)近直连 |

## 布局深化 · 楼排布重做：包内 treemap 城市街区（read-time）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| TM-1 | live 复看大包(javajdt/agent_tools) | 诊断"包内乱"真因 | 楼力导向散摆+过境街道,非 B1 路形 |
| TM-2 | Edit MapLibreView.tsx：window.__csmap 验证句柄 | 精准导航验证 | tsc 0；rebuild frontend |
| TM-3 | Edit map_geojson.go：arrangeBuildings + squarifyTreemap + insetRect/padRect | 读时包内 treemap 排布 | go build 0 |
| TM-4 | Edit map_geojson.go：buildRoadNetwork 取重排后楼 rect 定端点/文件骨架 | 路网随新楼位 | go build/vet 0 |
| TM-5 | Edit map_geojson_test.go：+TestSquarifyTreemap + 3 调用点补 buildingRects | 单测 | 全绿 |
| TM-6 | `up -d --build server` | 部署(read-time,不重跑 worker) | exit 0 |
| TM-7 | curl geojson 校验楼在区 bounds 内 | 后端验 | 483 楼 0 越界 |
| TM-8 | frontend-verify __csmap fitBounds 大包 + 世界/中景截图 | live 验 | 包内=干净 treemap 城市街区+街道留白,宏观有机不变,console 0 |

## 布局深化 · ③ 过境街道 LOD（frontend）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| SLOD-1 | Edit style.ts：干道/casing/街道 line-opacity 随 zoom 深缩放压暗，小路反向提亮 | 拉进包过境路退场 | tsc 0 |
| SLOD-2 | `up -d --build frontend`（含一次 TLS 超时重试） | 部署 ③ | exit 0 |
| SLOD-3 | frontend-verify fitBounds 大包深缩放截图 | live 验 | 过境街道淡出、包内街区+小路凸显、console 0 |

## 布局深化 · ④ A1 z3 函数房间（read-time）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| A1-1 | cypher 查 Entity 标签/属性 | 定符号 schema | 类型在 label(Function/Method/Struct..)非 kind 属性；File.file==symbol.file |
| A1-2 | 新增 pkg/graph/neo4j/symbols.go ReadProjectSymbols | 读时取符号 | go build 0 |
| A1-3 | Edit map_geojson.go：GetMapGeoJSON 读符号 + buildRooms（楼内 squarify 房间）+ counts | z3 房间派生 | go build/vet 0 |
| A1-4 | Edit map_geojson_test.go：+TestBuildRooms + 签名修 | 单测 | 全绿 |
| A1-5 | Edit style.ts：room-fill/outline/label 三层 + roomColor + zRoom LOD | 房间渲染 | tsc 0 |
| A1-6 | `up -d --build server` + curl | 后端验 | 6284 房间全落楼内/0 缺失；geojson 4.26MB |
| A1-7 | `up -d --build frontend` | 部署房间渲染 | exit 0 |
| A1-8 | frontend-verify __csmap fitBounds 深缩放截图 | live 验(踩渲染时序假阴) | queryRenderedFeatures 证 550 房间在渲；深缩放+提对比后清晰 |
| A1-9 | Edit style.ts 提对比(opacity/border/-100 色)+room-label minzoom 降 + MapLibreView 房间点击 | 房间可见+交互 | tsc 0；rebuild frontend |
| A1-10 | frontend-verify 深缩放(+2.2级)长 settle 截图 | A1 最终 live | 函数房间网格:名+面积∝LOC+蓝绿淡彩,console 0 |

## Cutover · 旧图谱下线、新地图上线

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| CO-1 | 查 /graph 路由结构 + UI 入口 | 定位 cutover 点 | /graph=旧 v2/legacy；/graph/map=新地图；无 UI 链到 map |
| CO-2 | Rewrite graph/page.tsx：默认渲染 MapLibreView，旧引擎降为 ?engine= 逃生口 | cutover | tsc 0 |
| CO-3 | `up -d --build frontend` | 部署 | exit 0 |
| CO-4 | frontend-verify /graph（非 /graph/map） | 验 Graph 标签即地图 | __csmap 在/url=/graph/330 区+506 路/console 0 |

## 修复 · geojson 陈旧缓存 bug（ETag 改 body-hash）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| FIX-1 | 读用户截图 PixPin_2026-06-14_02-24-24 | 症状定位 | 看到 M2 散摆+直线，非旧图——是陈旧 geojson |
| FIX-2 | 查 mapETag | 根因 | ETag 按 layoutVersion；读时派生改 body 不改 version → 304 复用旧 body |
| FIX-3 | Edit map_geojson.go/map_tiles.go：geojson ETag 改 mapBodyETag(body) | 根治 | go build/test 0 |
| FIX-4 | `up -d --build server` + curl ETag 验证 | 验 | 同 body→304；旧/异 etag→200 取新 body；新 geojson 含 6284 房间 |

## 审计 · Go 分析器包间调用边覆盖（支线 feat/callgraph-file-coverage）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| CG-1 | 读 analyzer.go/collector.go/ir_converter.go/loader.go/ssa_builder.go/callgraph.go | 摸清 SSA→CHA→ToIR 匹配链路 | 定位 funcKey 匹配点（ir_converter 365-423）+ FreeNonRootSyntax 只释放非 root |
| CG-2 | `go build ./pkg/analyzer/golang/` + `go version` | baseline | go1.26.0；build exit 0 |
| CG-3 | 新建 crosspkg_groundtruth_test.go（多包 fixture：普通/方法/接口/泛型）跑 TestCrossPkgCallCoverage | ground-truth 决定性测试 | 修复前 generic-method/generic-func 落无 file 桩、FAIL，坐实泛型漏边 |
| CG-4 | grep x/tools ssa.go 确认 Function.Origin 语义 | 选根因解 | Origin() 非实例返回 nil，可安全 guard |
| CG-5 | grep baseTypeName 全部用法 | 评估 blast radius | concurrency/dataflow/cfg/ssaedges 共用，去 `[` 后缀一致受益 |
| CG-6 | Edit collector.go（Origin 解析）+ ir_converter.go（baseTypeName 去泛型后缀） | 根因修复 | 两处最小改动 |
| CG-7 | 重跑 TestCrossPkgCallCoverage | 验泛型救回 | PASS：6 类调用全 renderable |
| CG-8 | 新建 TestRepoCallCoverageReport 对本仓库自分析分桶 | 仓库级对账 | 见 06 文档表格 |
| CG-9 | `git stash` 源改 → 跑 baseline → `git stash pop` | 取修复前 pristine 数字 | baseline：generic-leftover 25、internal-missing 6976 |
| CG-10 | 加 internal-missing 子分桶（init/dollar/bracket/CLEAN）+ distinct (src,tgt) 计数 | 判定真实丢失 vs 合成函数 | 仅泛型修复后：bracket=0、CLEAN=0（除泛型外无真实声明符号被漏） |
| CG-11 | 实验性加 wrapper Object() 修复 → 重测 | 评估 wrapper 修复收益 | 跨包 distinct 6147→6148(+1)、重复边+4945 → 判为伪修复，撤销 |
| CG-12 | 撤销 wrapper 修复，恢复仅泛型修复 | 只交付真修复 | empty-pkg 回 2087、generic-leftover 0 |
| CG-13 | 给 TestRepoCallCoverageReport 加 testing.Short() skip | 测试卫生（12s 重测试 -short 跳过） | -short 下 SKIP、ground-truth PASS |
| CG-14 | `go vet ./pkg/analyzer/golang/` + `go build ./...` + `go test ./pkg/analyzer/golang/` | 回归验证 | vet 0 / build 0 / test ok 12.7s 全绿 |

### 符号级边捆绑（文件内街道网格，03-design-edge-bundling）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| EB-1 | `go build ./pkg/api/graph/` | 编译路由器 + buildRooms 接线 | 通过 |
| EB-2 | `go test ./pkg/api/graph/ -run 'TestNewFileRouter\|TestRoute\|TestBuildBundle\|TestDominantRel' -v` | 路由器单测（格点/路由/流量累加/确定性/退化） | 7 测全 PASS |
| EB-3 | `go test ./pkg/api/graph/` + `go vet` | 全包回归（含改后 TestBuildRooms 加 bundle 断言） | ok / vet 0 |
| EB-4 | `npx tsc --noEmit`（web/app） | 前端类型检查（style.ts/MapLibreView 改动） | exit 0 |
| EB-5 | `docker compose -p deployments up -d --build --no-deps server` | 部署 server（geojson 出 bundle 段） | 重建+recreate（uptime 归零、healthy） |
| EB-6 | curl `/api/v1/projects/<pid>/graph/map/geojson` + python 统计 | 验 geojson 出 bundle | bundle=5100 flow1-18 mean1.66 domRel{RETURNS2590,CALLS2406,IMPLEMENTS104} zero-len=0 |
| EB-7 | `docker compose ... --no-deps frontend` | 部署前端（渲 road-bundle-intra） | 重建+recreate |
| EB-8 | `node scripts/verify-bundle.cjs`（puppeteer） | 症状级 live 验证 neo4j/client.go（93 房/236 段/maxflow18） | fitBounds 全楼 z≈10.2：bundle=275 room=103 label=78，console error 0 |
| EB-9 | `/tmp/probe_diag.cjs` 探对角线来源 | 证据定位穿卡片对角线 | road-call-cross131 + road-street81 + road-local8 = 跨文件边（非 intra），故 LOD 在 zRoom 前淡出 |
