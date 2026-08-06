# 05 交付（切片 R1：ELK 布局核心）

> 状态：代码完成 + 单测/集成/性能门禁全绿（Go 单测 + Node 冒烟 + 真实 CLI -count=10 + dogfood 量级 bench）。
> live 验收（隔离栈端到端 + 浏览器观感）留给后续 R2/R3，本切片不碰 live docker 栈。

## 1. 需求与范围

ADR 0023 修订 R / 03-design.md 第五节：用 ELK（elkjs）取代已合 main 的 cartogram 布局 + 干道 A* 捆扎，
作为图谱地图的布局引擎。R1 只做布局核心（引擎 + Go 接入 + 退役 cartogram/router + 固化 + 确定性/规模 bench），
不碰瓦片 proto 适配（R2）、deck.gl 样式（R3）、交互（R4）。

## 2. 现状（改前）

- `pkg/graph/layout/`：cartogram.go（两级 squarified treemap 装箱）+ router.go（社区干道网格 A* 捆扎）+
  street.go（瓦片时社区内街道 A*）+ types.go（Result：Nodes/Communities/Blocks/Trunks）+ version.go（diff 三档）+
  validate.go（零重叠/零穿楼）。
- `pkg/graph/neo4j/layout.go`：LayoutPrecomputer 编排 + WriteLayout（含 LayoutTrunk 持久化）+ readExistingLayout。
- `pkg/graph/maptile/builder.go`：消费 Result.Trunks + 瓦片时跑 CommunityStreetGrid A* 物化街道。

## 3. 设计落地

**架构**：layout 包定义 proto-free 的 `Layouter` 接口（LayoutGraph→LayoutGeometry）。ELK 实现走子进程
（pkg/graph/layout/elk）：Go 编码 LayoutRequest proto 喂 Node CLI stdin，CLI 跑 elkjs 后回吐 LayoutResponse。
CLI 内部 **compound 分治**：按社区分别跑 ELK（每社区文件数有界）+ 顶层社区摆位，组装成世界坐标——
避免单次 5 万节点巨图。确定性 = 固定 `elk.randomSeed=1` + 全部输入按 id 排序。

**边路由模型换代**：放弃旧三段式 Trunk/街道捆扎，改为 ELK 原生正交端口边路由。`layout.Result.Trunks` →
`layout.Result.EdgeRoutes []EdgeRoute`（含 Points 正交折线 + SourcePort/TargetPort + Arrow 箭头朝向 +
CrossCommunity + CommunityA/B + Weight + SemanticClass + CornerRadius）——这是留给 R2 瓦片产线的边几何源。

## 4. 变更清单（文件 : 关键点）

新增：
- `proto/maplayout/v1/layout.proto`（+ 生成 layout.pb.go）：LayoutRequest/Response/CommunityInput/NodeInput/EdgeInput/RoutedEdge。
- `deployments/docker/layout-elk/`：Node ELK CLI（index.ts 用 elkjs，stdin proto 入 / stdout proto 出）+ package.json + tsconfig + test/smoke.js + .dockerignore。
- `pkg/graph/layout/elk/client.go`：`Client` 实现 `layout.Layouter`，`exec.CommandContext` 调 CLI，ctx 全程响应 + timeout + stderr 捕获。
- `pkg/graph/layout/elk/client_integration_test.go`：真实 CLI 契约 + 确定性(-count=10) + ctx 取消测试。
- `pkg/graph/layout/elk/perf_test.go`：dogfood 量级布局耗时门禁（<5min）。
- `pkg/graph/layout/compose.go`：buildLayoutGraph（构造 ELK 输入）+ mapGeometry（ELK 几何 → Result，含符号/包节点 z3 锚点摆位）。
- `pkg/graph/layout/grid_layouter_test.go` + `pkg/graph/layout/layouttest/grid.go`：确定性 fake Layouter（单测脱离 ELK CLI）。

重构：
- `pkg/graph/layout/types.go`：Options 改 ELK 参数（NodeSpacing/LayerSpacing/CommunityPadding/CommunityGap/FileWidth/FileHeight）；
  Result.Trunks→EdgeRoutes；新增 Layouter/LayoutGraph/LayoutGeometry/EdgeRoute；Compute/ComputeIncremental 加 `layouter` 参数；
  mergeTrunksByCommunity→mergeEdgeRoutesByCommunity。
- `pkg/graph/layout/validate.go`：契约改为「节点零重叠 + 卡片含于容器 + ELK 边路由正交」（退役干道穿楼/街道穿楼）。
- `pkg/graph/neo4j/layout.go`：WithLayouter 注入；Compute/ComputeIncremental 传 layouter；produceTiles 去掉 forEachEdge；
  LayoutTrunk 持久化 → LayoutEdgeRoute（replaceEdgeRoutes/readLayoutEdgeRoutes）。
- `pkg/graph/neo4j/client.go`：索引 idx_layout_trunk → idx_layout_edge_route。
- `pkg/graph/maptile/builder.go`：去掉瓦片时 A* 街道路由；改为分流预计算 EdgeRoutes（社区内→LOD2 道路；社区间→低清层干道）。
- `cmd/worker/main.go` + `pkg/api/router.go` + `internal/config/config.go`：注入 elk.New + ELK CLI 配置（去掉 LayoutGridResolution）。
- `deployments/docker/Dockerfile.worker` + worker-java/java-soot/rust/joern：加 elk-builder 阶段 + node 二进制 + CLI（layout 在每个 worker 跑）。

退役（git rm）：cartogram.go、router.go、street.go 及其 _test.go。

## 5. 验证结果

- Node ELK CLI 冒烟（test/smoke.js）：2 容器 / 7 节点 / 5 边（1 跨区），节点零重叠 + 边正交 + 容器包含子节点 + 两次跑字节级一致。
- Go 编排单测（fake gridLayouter）：确定性、增量三档、边路由按社区复用——全绿。
- ELK 真实 CLI 集成（-count=10）：layout.Validate 契约绿 + 确定性 + 已取消 ctx 即返回 error——全绿 8.6s。
- dogfood 量级 bench：42.3k 节点 / 150 社区 / 21k 边路由，全量布局 **5.9s**（远低于 D10 的 5min 门禁），契约绿。
- maptile / graphtest：EdgeRoutes 分流瓦片 + 契约——全绿。
- `go build ./...` + `go vet`（graph/api/config/cmd）——全绿。

## 6. 留给 R2 的对接

R2 瓦片 proto 适配直接消费 `layout.Result.EdgeRoutes`（已含 bendpoints/端口/箭头/语义类/CrossCommunity/CommunityA-B/Weight/CornerRadius）。
当前 R1 为「不崩对等迁移」把 EdgeRoutes 临时映射进既有 map/v1 proto（社区内边→RoadColumns、社区间边→TrunkLine），
R2 应把这些字段一等化进瓦片 proto（端口/箭头/容器标签 tab/统一卡片元数据）并按 LOD 切分。

## 7. 已知阻塞 / 需决策（P 级）

**server 镜像无法内置 node**：`pkg/api/graph/service.go` 的 RebuildProjectLayout 端点在 server 进程内直接调
`ComputeProjectLayout` → 会起 ELK 子进程，但 `Dockerfile.server` 用 `distroless/static-debian12` 基础镜像
（无 glibc/libstdc++，跑不了 node）。两条根本解，需用户拍板（属 P 级部署决策，本切片未自行决定）：
1. server 基础镜像换 node 可托管的基（distroless/cc 或 debian-slim + 拷 node）；或
2. rebuild 端点改为入队后由 worker 执行（行为变更，需独立设计）。
worker 侧（layout 在分析成功后真正跑的地方）已全部内置 node+CLI，分析链路布局不受此阻塞影响——仅手动 rebuild 端点待决。
