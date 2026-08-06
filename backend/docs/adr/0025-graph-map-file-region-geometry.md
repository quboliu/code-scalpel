# ADR 0025：Graph Map 文件地块作为唯一几何事实源

状态：accepted（2026-06-16，grill-with-docs + Claude 评审后确认）

## 背景

ADR 0023 已确认 graph map 要按真实地图心智呈现，ADR 0024 已确认边只能通过统一路网表达。后续实现符号层时暴露出新的几何分叉：用户看到的文件色块来自 `territories.file` 的不规则 province，但文件内符号布局仍被 `buildingRects[file]` 的内缩矩形限制，文件级道路和文件内路由又继续读取 rect center、rect exit 与 `sl.seed`。结果是 `api/project/handler.go` 这类文件的符号集中在可视色块偏左下方，道路也存在从旧矩形出发的风险。

这个偏移不是偶然 bug，而是 territory 算法的构造性结果：file province 会按 Voronoi 向空旷方向扩张，`buildingRects` 只是生成 province 的种子，通常不会处在 province 的视觉中心。因此继续用 `buildingRects` 作为布局空间，或只把中心点从 rect center 改成 centroid/polylabel，都会把旧模型带回系统。

## 决策

1. **文件地块是文件级唯一几何事实源**
   Graph map 中一个 file 的最终可视 province 被提升为 `FileRegion`。文件内符号布局、文件标签锚点、文件级 route anchor、boundary gate、点击命中和文件内路由都必须读取 `FileRegion`，不能再各自从 `buildingRects`、`box` 或 `sl.seed` 推导几何。

2. **`buildingRects` 只作为 territory seed 与 fallback**
   `buildingRects[file]` 仍可用于生成 file province、硬认领原始建筑格子，以及 province 缺失时的兜底；一旦 `FileRegion` 存在，下游布局和路由不得把 rect 当文件真实边界或中心。

3. **消灭 `box + province` 双事实源接口**
   符号布局接口必须迁移为 `arrangeSymbolsInRegion(..., region FileRegion)` 这类单事实源签名。继续传 `box + province` 会让实现者自然地用 rect 算半径、margin、seed size 或 clamp，是旧 bug 的接口根源。

4. **符号布局在整个文件地块内做确定性中心外扩**
   符号按 degree 降序排序，高 degree 优先靠近 `FileRegion.VisualCenter`。候选点在 file province 内生成，并以面积、边界 clearance 和确定性 hash 为依据向外均匀扩散；同 degree 再按 kind、LOC、startLine、name、ID 稳定排序。视觉中心应使用最大内切圆心 / pole of inaccessibility 一类在多边形内部且离边界最远的点，不用普通 centroid 作为布局中心。

5. **`sl.seed` 和 `symbolSeedRect` 不再是路由事实源**
   旧 `symbolSeedRect` 是为矩形网格路由制造的房间块，不能继续作为文件内路由输入。文件内关系路由应读取真实 symbol anchor 与 `FileRegion`，必要的 clearance 是锚点周围的通行约束，不是旧 seed rect。

6. **文件级与文件内路由迁移到同一几何模型**
   文件级 route anchor 使用 `FileRegion.VisualCenter` 或等价 route anchor，文件边界出入口使用 `FileRegion.BoundaryExit`，不再使用 `rectExit`。文件内符号路由从 `newFileRouter` 的矩形行列/gap 模型迁移到符号级 backbone / region-aware 路由图，并复用 ADR 0024 的 RoadSegment / RelationshipPath 归属模型。

7. **复用既有 polygon 与 backbone 原语，但不复活旧符号多边形输出**
   `computeSymbolTerritories` 中的 polygon mask / 扫描线能力可以下沉复用给 `FileRegion` 内部采样；现有 backbone / bundling 原语可下沉到符号级路由。不得为了“填满”文件色块而复活符号多边形输出，避免 GeoJSON 体积回爆和视觉层级倒退。

## 考虑过的方案

- **只改 `radialLayoutCenter` 为 centroid 或 polylabel**：否决。候选半径、clamp、seed size 和路由仍由 rect 控制，只会修正一个点，不会消灭旧几何模型。
- **删除 `pointInRect` 后继续传 `box + province`**：否决。只要 `box` 仍在接口里，旧矩形仍会用于 margin、scale、seed 或 fallback，问题会复发。
- **继续使用 `newFileRouter`，只让符号 anchor 自由分布**：否决。网格 router 会把自由散点重新聚成伪行列，路由仍不属于真实 file province。
- **完全 CVT / Lloyd 作为主布局**：暂不选为主路径。它能让分布更均匀，但增删低 degree 符号可能大幅移动高 degree anchor；主路径应优先保持确定性和中心高权重稳定，可在外圈做有界松弛。

## 后果

- Graph map 几何层会新增 `FileRegion` 模块或等价深模块，集中封装 rings、bbox、area、visual center、contains、boundary exit、interior samples 和 label anchor。
- `buildRooms`、符号布局、文件级 route context、file backbone gate、文件内路由都需要迁移调用边界；这不是只改一个布局函数的小修。
- `buildingRects` 在下游只能作为 fallback 和空间索引，不能作为文件真实几何；测试应能检测任何重新依赖旧 rect 的回流。
- 当前 `newFileRouter` 与 `symbolSeedRect` 会被替换或退出主链路。保留它们作为主路径即违反本 ADR。
- 输出必须保持确定性，保证同输入多次 GeoJSON body 稳定，避免 ETag / 304 语义抖动。

## 验收约束

- 构造 province 明显大于旧 rect 且旧 rect center 仍在 province 内的 fixture；新布局中 rank0 symbol 必须靠近 `FileRegion.VisualCenter`，且一部分 symbol 能落在旧 rect 外。
- 所有 symbol anchor 必须在 file province 内，并满足设计 clearance；文件级 route gate 必须落在真实 province 边界附近。
- degree 高的 symbol 到视觉中心的距离整体更小；同输入重复输出稳定；增删低 degree symbol 不应大幅移动高 degree anchor。
- 文件级与符号级 RelationshipPath 的端点必须贴近真实 symbol/file anchor，高亮仍复用 RoadSegment，不允许新增脱离路网的 focus line。
- live 验收必须覆盖 `api/project/handler.go` 这类不规则 file province，确认符号不再集中在偏左下角，且道路不再从旧矩形边界出发。

## 相关

- ADR 0021：地图级确定性布局
- ADR 0023：知识图谱地图化：世界坐标固化 + 道路路由 + MapLibre 演进
- ADR 0024：统一图谱路网与关系高亮事实源
- `CONTEXT.md`「图谱地图化可视化」词条：文件地块、Road Network、RelationshipPath、Map Road Artifact
- `agentic/tasks/202606160205-symbol-layout-diagnosis/claude-review/claude-review-output.md`
