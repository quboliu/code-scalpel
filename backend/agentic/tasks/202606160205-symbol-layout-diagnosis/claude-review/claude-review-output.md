# Claude 评审输出：Graph Map 统一几何模型

> 评审范围：`pkg/api/graph/map_geojson.go`、`map_symbol_layout.go`、`map_territory.go`、`map_router.go`、`map_geojson_test.go`。
> 评审性质：只读代码核对 + 设计评审，未改业务代码。
> 评审依据：实际读码核对，非纯转述 prompt。下文凡引用行号均已核对当前 HEAD `760cec19`。

---

## 1. 总体结论

**部分赞同，方向正确，但收口范围仍不够，且漏了一条更底层的根因和两处现成可复用资产。**

赞同的部分：

1. 「可视几何（territory province）与布局几何（buildingRects 内缩矩形）分裂」是真实根因，代码可核对，不是显示错觉。
2. 「不要修补 `radialLayoutCenter`、不要只删 `pointInRect`、不要调参」是对的。这些都是在错误模型上叠补丁。
3. 引入统一 `FileRegion` 作为唯一几何事实源、把符号布局 / label / 路由锚点 / gate 全部迁过去，方向正确。

必须修正 / 补强的部分：

1. **根因还差一层**：province 与 rect 中心不是「偶然」偏离，而是 territory 算法的**构造性偏移**——Voronoi 向空旷方向（远离邻居、吃海洋）扩张，rect 永远不在自己 province 的视觉中心。这决定了「换成 province 中心」不是可选优化，是唯一正确解；也决定了你不能用「rect 中心 + 微调」糊弄。
2. **几何事实源其实有三个不是两个**：`buildingRects`（treemap 种子）、`territories.file`（可视省）、`sl.seed`（**路由网格实际输入**，见 `map_geojson.go:1148` → `1206`）。`FileRegion` 必须同时收口第三个，否则路由照样回到旧世界观。
3. **两处现成资产 prompt 没提到**：
   - `computeSymbolTerritories`（`map_territory.go:239`）当前是**死代码**（无业务调用点，仅定义 + 测试；符号已改画 Point 徽章不再画多边形，见 `map_geojson.go:1145` 注释）。它内部的**扫描线把多边形栅格化成 mask + 最近点认领**恰好就是 polygon-aware 撒点要用的核心原语，应当复用而不是重写一套 point-in-polygon。
   - `backbone`（Gabriel 图 + Dijkstra 走廊 + 逐段 bundling，`map_geojson.go:834` 起）已是社区级/文件级共用的「自相似路网」原语。文件内路由不应再用网格 `newFileRouter`，而应把同一个 backbone 原语**下沉到符号层**，全图三级同构。
4. **degree 信号在真实数据里很稀疏**：用户给的 `handler.go` 8 个符号里 7 个 degree=0。这意味着「degree 越高越靠中心」在多数文件里几乎看不出梯度，真正决定排序的是 tie-break（kind/loc/line）。这不否定方案，但要求你对「degree 中心优先」的视觉预期保持诚实，或把 degree 升级成复合重要度。

---

## 2. 根因判断

### 2.1 确认「可视几何 / 布局几何分裂」成立

核对链条：

- `buildRooms`（`map_geojson.go:1131`）：`box := insetRect(buildingRects[file], buildingWall)`，把旧矩形内缩矩形当布局主空间。
- `arrangeSymbolsByDegreeInProvince`（`:1147`）把 `territories.file[file]` 作为 `province` 传入，但 province 全程只当**裁剪条件**：
  - `radialLayoutCenter`（`map_symbol_layout.go:299`）：只要 `boxCenter` 在 province 内就直接返回 boxCenter。
  - `centerOutCandidate`（`:241`）：先算 `rayRectExitDistance`（rect 限半径），province 只能进一步缩短半径（`:243`），最后 `clampPointToRect`（`:258`）把点夹回 rect。
  - `validSymbolPoint`（`:262`）：必须 `pointInRect`。

结论：符号永远被关在 `insetRect(buildingRects[file])` 这个小矩形里。`handler.go` 实测 symbol 均值 `[0.089,-0.291]` ≈ 旧 rect 中心，province 视觉中心在 `[0.16~0.18,-0.13]`，偏移量就是 rect 中心到 province 视觉中心的位移。**症状与代码一一对上，判断成立。**

### 2.2 更底层根因（prompt 缺这一层）

province 与 rect 为什么系统性偏离，而不是随机偏离？看 `computeTerritories`（`map_territory.go:34`）：

- 每个 grid cell 归「最近建筑中心」（Voronoi，`:118`），超 `cutoff` 判海洋（`territoryCutoffMul=2.6`，`:22`）。
- 一个文件能吃到的地盘 = 它在「邻居 Voronoi 边界」与「海洋 cutoff」之间能占的所有格子。
- 因此 province 朝**邻居稀疏 / 临海**的方向膨胀，朝邻居密集方向被压缩。
- 净效果：**building rect 恒偏在自己 province 内空旷反方向的一侧**，rect 中心几乎不可能是 province 的视觉中心。这是构造性、确定性的偏移，不是边缘 case。

这一层的工程含义：

1. 「把中心从 rect 中心换成 province 视觉中心」是**唯一正确解**，不存在「修一下 rect」的等价替代（prompt 禁止项第 3/4/5 条正确）。
2. 必须用 **pole of inaccessibility（最大内切圆心）**，不能用 centroid。`handler.go` 这种凹形 province，centroid 可能贴边甚至落在凹口外（实测 centroid `[0.163,-0.139]` 与 bbox center `[0.180,-0.128]` 已不同）。代码里 `ringInteriorPoint`（`map_territory.go:507`）已经在做「撒点取离边界最远的内点」=近似 pole，应升级复用它。

### 2.3 一个连「province 裁剪」都没做对的隐藏 bug

`rayProvinceExitDistance`（`map_symbol_layout.go:500`）对所有 ring 的所有边取**最近正向交点**。对凹多边形 + 含洞（多 ring）province，从内点沿某些角度射出，最近交点可能是另一片环或洞边，半径被错误缩短 → 即使留在 province 内也会**朝某些角度被异常压扁**。所以现状不仅是「在小 rect 里撒」，连「province 裁剪」本身对凹形/多环都不稳。`FileRegion.BoundaryExit` 必须定义为「沿射线 inside→outside 的第一次穿越」，并显式处理洞（hole ring 反向）。

---

## 3. 对 `FileRegion` 方案的评审

### 3.1 方向对，但要把它定成「唯一构造点 + 唯一事实源」，否则旧矩形会回流

赞同把 `FileRegion` 做成强制几何模型。补三条硬约束，否则方案不够彻底：

1. **唯一构造点**：`regions` 只在 `computeTerritories` 之后构造一次（`map_geojson.go:261` 附近），输入 = `territories.file` + `buildingRects`（仅 fallback）。下游任何函数**不得**再从 `buildingRects` 现算几何。
2. **签名层面消灭 `box + province` 并存**：prompt 已点到（禁止项第 10 条），赞同。`arrangeSymbolsByDegreeInProvince(..., box, province)` 这种签名本身就是 bug 温床——只要 box 还在参数里，就有人会拿它算半径/clamp。新签名只收 `region FileRegion`，rect 一律不进符号布局层。
3. **第三事实源也要收口**：`sl.seed` 现在是路由网格的真实输入（`map_geojson.go:1148`）。如果 `FileRegion` 只改符号锚点不改 seed/路由，下一轮 bug 就是「符号对了、路网还从旧 seed rect 网格出发」。

### 3.2 `FileRegion` 字段定稿建议（比 prompt 更收敛）

```go
type FileRegion struct {
    FileID       string
    Rings        [][][2]float64 // 来自 territories.file[file]；外环 CCW、洞 CW
    BBox         layout.Rect    // 仅空间索引/scale 估算，禁止当几何边界
    Area         float64
    VisualCenter point2         // pole of inaccessibility（最大内切圆心）—— 布局中心 & RouteAnchor
    LabelAnchor  point2         // 复用 ringTopAnchor（贴顶 chip）
    InRadius     float64        // VisualCenter 处最大内切圆半径 —— 给 scale/clearance 定标
    mask         *regionMask    // 复用 computeSymbolTerritories 的扫描线 mask，缓存
}
```

关键点：

- `RouteAnchor` 不必单列，直接 = `VisualCenter`（道路从视觉中心发出才符合「省会出城」直觉）。多一个字段多一个不一致来源。
- `InRadius`（内切圆半径）是 prompt 漏的关键量：它同时给「sunflower 全局 scale」和「边界 clearance」定标，避免再去摸 `box.W/H`。
- `mask` 缓存：撒点、Lloyd、Contains、采样全部走它，O(1) 命中，且与可视像素同源。

### 3.3 仍不够彻底的地方

- prompt 的 `InteriorSamples(seed, n)` 没规定**确定性来源**。必须钉死：种子 = `FileID`（已排序 hash，参考 `radialPhase`），禁止 `Math.rand`/map 迭代序，否则 ETag（`mapBodyETag`，`map_geojson.go:145`）会抖、304 缓存语义被破坏。
- prompt 没说**多岛归属策略落点**。建议默认：符号按岛面积比例分配，单岛份额 < 1 个符号的小岛不放符号（避免孤点），其余落最大岛。prompt 末尾「默认 largest island」可作为 n 很小时的退化，但 n 大且存在多个大岛时按面积分配更诚实。

---

## 4. 推荐架构边界

迁移到 `FileRegion`（事实源）：

| 现状 | 现取几何 | 迁移后 |
| --- | --- | --- |
| `buildRooms` 符号布局 | `insetRect(buildingRects[file])` | `region.VisualCenter` + `region.mask` 撒点 |
| 符号 label / chip | （前端按 building chip） | `region.LabelAnchor`（=ringTopAnchor） |
| `sl.seed` → 路由网格 | 符号种子矩形 | 直接用符号 anchor 点 + clearance，弃网格 |
| `buildRouteCtx` / `buildFileBackbones` | `buildingRects`（rect center） | 文件 backbone 节点中心 = `region.VisualCenter` |
| `backbone.gate` 文件级 | `rectExit(bounds)`（`:952`） | `region.BoundaryExit(from, toward)` |
| `buildRoadNetwork.endpoint` 文件端点 | `buildingRects[fileID].Center`（`:677`） | `region.VisualCenter` |
| 文件 label 锚点（building 要素） | `ringTopAnchor`（已对） | 并入 `region.LabelAnchor`，去重 |

保留 `buildingRects`（且仅限这些）：

1. `computeTerritories` 的 Voronoi 种子 + 硬认领矩形（`map_territory.go:71,108`）——territory 本来就靠它生成。
2. `arrangeBuildings` 嵌套 treemap（`map_geojson.go:1382`）——它就是「定楼在哪」的算法，rect 是它的天然产物。
3. `FileRegion` 构造时 province 缺失的 fallback（小项目/退化）。
4. `computeProjection` 仍按社区 `Bounds`（`:471`），与文件 region 无关，不动。

**社区级路网（`buildBackbone` 用 `com.Bounds`，`map_geojson.go:890`）本轮可不动**：社区 bounds 是力导向 tile，本就是真实矩形区域，`rectExit` 在这一层语义自洽。本轮收口只到「文件级 + 符号级」。把社区 gate 也 polygon 化（用 `territories.pkg`）列为后续，不混进这次切片，避免战线过长。

---

## 5. 推荐算法

目标：确定性、O(n) 量级、degree 中心优先、均匀铺满、凹形安全、多岛、**且高 degree 锚点对低 degree 增删稳定**（prompt 的 degree 测试要这条，CVT 全局松弛给不了，必须设计进去）。

### 5.1 主方案：polygon-clipped 向日葵 + 冻结高 degree 的有界松弛

不要推翻现有 golden-angle 思路——**它本身没错，错的是中心、半径上限、clamp 三件套**。修对这三件，向日葵天然满足「中心向外 + 均匀 + 增量稳定（rank k 的位置只依赖 k）」。

步骤：

1. `center = region.VisualCenter`（pole，非 centroid）。`phase = hash(sorted ids)`（复用 `radialPhase`）。
2. **全局 scale 定标**（这是「铺满 province」的关键，prompt 没给）：
   `s = α · sqrt(Area / n)`，α≈1.05（六边密铺因子）。使最外 rank 的 `r=s·sqrt(n-0.5)` 大致触达 province 范围，而不是缩在中心一小簇。
3. 符号排序：`degree desc` → kind 优先 → loc desc → startLine → name → id（沿用现有 tie-break，`map_symbol_layout.go:121`）。
4. 逐 rank 放点：`θ = phase + k·goldenAngle`，`r = s·sqrt(k+0.5)`，`p = center + (cosθ,sinθ)·r`。
   - 若 `p` 出 province：沿 `center→p` 射线取 `region.BoundaryExit`，回退到「边界内缩 clearance」处（**不是** clamp 到 rect，**不是** 二分拉回 centroid）。
   - clearance = `min(0.5·s, β·localInRadius)`，保证徽章在「文件铺满屏」的 zoom 下不压界。
5. **稳定性保证**：rank 与 (center, s, phase) 决定位置，s 只依赖 Area/n。增删一个 degree=0 符号：n 变 1，s 略变，但高 degree（小 rank）半径 `s·sqrt(k)` 变化量随 k 增大、对 rank 0~3 影响极小。要更硬可把内圈 high-degree 的 s 用 `n` 的平滑函数或固定内圈 scale，外圈才随 n 伸缩。
6. **凹形 / 均匀度补偿（可选，仅对外圈 degree=0 点）**：在 `region.mask` 上跑 2~3 次 Lloyd（每点移到其 Voronoi cell 在 mask 内的质心），**冻结内圈高 degree 锚点**。这把向日葵在凹形里的空洞填匀，又不破坏中心优先与高 degree 稳定。

### 5.2 备选方案：masked CVT（均匀度更好，稳定性更弱）

若产品更看重「绝对均匀铺满」而非增量稳定：

1. hash 抖动撒 n 个初始点进 `region.mask`。
2. 在 mask 上跑 8~12 次 Lloyd（**完全复用 `computeSymbolTerritories` 的栅格最近点认领循环**，`map_territory.go:326`，只多加一步「按 cell 求每点质心」）。得到 n 个铺满 province 的均匀槽位。
3. 槽位按到 `VisualCenter` 距离升序，符号按 degree 降序，i↔i 分配 → degree 中心优先。

缺点：Lloyd 是全局的，增删符号会整体重排，**过不了「增删低 degree 不动高 degree」测试**。所以我把它列备选，不是主选。

**结论：主选 5.1（向日葵 + 冻结松弛），它同时满足 prompt 的 degree-stability 测试与铺满要求；CVT 只在放弃增量稳定要求时才用。**

### 5.3 复杂度 / 确定性

- 5.1：O(n · ringPts) 量级（每点一次 BoundaryExit）；mask 构建 O(gridN² · ringPts) 一次性、可缓存。单文件 n 通常几十，整图可接受。
- 确定性：排序后布局 + hash phase + 栅格遍历有序，字节级稳定，满足 ETag 不抖。

---

## 6. 路由方案

核心原则：**三级路网同构于一个 `backbone` 原语，端点/网关全部来自 `FileRegion`，删掉网格 `newFileRouter`。**

### 6.1 跨文件 / 文件级路网

- `buildRoadNetwork.endpoint`（`map_geojson.go:677`）：`buildingRects[fileID].Center` → `region.VisualCenter`。道路从省视觉中心出发。
- `buildFileBackbones`（`:912`）：节点中心从 rect center → `region.VisualCenter`；`backbone.bounds` 不再塞 rect，`gate` 改调 `region.BoundaryExit(center, toward)`（`:951` 的 `rectExit` 文件级弃用）。
- 跨文件 rel 边（`:1260`）端点已是 `symbolAnchor`（对的，保留），但中途走廊 gate 来自文件/社区 backbone——文件级 gate 换 `BoundaryExit` 后，走廊就从真实省界出城，不再从小 rect 边出。

### 6.2 文件内符号路由（重点重构）

`newFileRouter`（`map_router.go:57`）假设房间矩形**整列对齐**（`clusterCoords` 按 X 左沿聚类、`pitchX` 取相邻列差）。但它的输入 `sl.seed` 来自向日葵/自由撒点，**今天就已不是网格**——`clusterCoords` 会把散点聚成一堆伪列，路由退化成伪网格折线。这是已经在发生的退化，不是未来风险。

彻底做法（与 5.1 同源、fractal 一致）：

1. 文件内建一张 **符号级 backbone**：节点 = 符号 anchor（可选加少量 interior Steiner 采样点，来自 `region.InteriorSamples`，疏导密集区）。用已有 `newBackbone`（Gabriel 图，平面无交叉含 MST）即可，无需新数据结构。
2. rel 边沿符号 backbone `pathDirected` 走廊路由（复用 `routeAlongBackbone`、`accumulatePoly` 的逐段 bundling + `filletPolyline` 圆角），与社区/文件级**同一套代码路径**。
3. 约束：走廊尽量不穿出 `region`（边若穿界，打断点投影回 `BoundaryExit` 或丢弃该 Gabriel 边）；anchor 周围留 badge clearance（节点本身就是 clearance 中心，不必再造 seed rect）。
4. GeoJSON schema（`relEdge` / `bundle` / `segmentIds`）**保持不变**，只换几何生成器。前端零改动。

收益：删掉 `newFileRouter` + `fileRouter` 整套网格机制（`map_router.go` 约一半代码）、删 `symbolSeedRect`（`map_symbol_layout.go:311`，本就是为网格路由造的，FileRegion 后无用），三级路网收敛到一个 backbone 原语。符合仓库既有「自相似 fractal 路网」设计语言。

### 6.3 一个必须显式处理的退化

符号 < 2 或 Gabriel 退化时，现状回退直线兜底（`map_geojson.go:1218`、`map_router.go` 返回 nil）。新方案保留同样的直线兜底（anchor→anchor），不丢边。

---

## 7. 测试与验收

### 7.1 回归 fixture（最关键，现有测试缺这个形态）

现有 `TestArrangeSymbolsInProvinceRadial`（`map_geojson_test.go:766`）的 box 与 province 基本同域，**捕不到真 bug**。新增 fixture：

- province bbox 远大于 building rect，且 **rect 中心在 province 内但明显偏离 VisualCenter**（直接照 `handler.go` 实测数据造：province ≈ `[-0.16,-0.37]..[0.52,0.11]`，rect 在左下小块）。
- 断言：
  1. 旧算法（rect-center）下 rank0 距 VisualCenter > 阈值（证明能复现 bug）。
  2. 新算法 rank0 距 `region.VisualCenter` < 小阈值。
  3. 至少 ⌈n/3⌉ 个符号锚点落在旧 building rect **之外**（证明真的铺到了 province）。

### 7.2 几何合同测试

1. 所有 symbol anchor `region.Contains(p)` 为真。
2. anchor 到 province 边界距离 ≥ clearance（注意：前端徽章是按 zoom 的固定像素 icon，世界半径随 zoom 变，**不能断言「> 固定 glyph 半径」**；改为断言「≥ 设计 clearance（∝ 槽间距）」，否则是个永远证不出来的合同）。
3. 文件级 route gate 落在真实 province 边界 ε 邻域（不是 rect 边）。
4. cross/intra route 端点贴近真实 symbol anchor（≤ ε）。

### 7.3 分布测试（n 充分时）

1. 符号锚点均值到 VisualCenter 距离 < 阈值（**直接锁住「偏左下」回归**）。
2. 角向分布：把锚点按象限/八分扇区计数，最大扇区占比 < 上限（不能单侧堆积）。
3. 覆盖率：province 内 InRadius 网格中「有锚点邻近」的格占比达标（铺满证据）。

### 7.4 degree 测试

1. 按 degree 分桶，桶内平均「到中心距离」随 degree 升高单调下降。
2. 同 degree 排序稳定（重跑字节一致）。
3. **增量稳定**：删 1 个 degree=0 符号，所有 degree≥1 锚点位移 < 小阈值（这条直接判 5.1 vs 5.2，CVT 会挂）。

### 7.5 特殊 polygon

1. 凹多边形（centroid 落界外）：VisualCenter 仍在内、所有锚点在内。
2. 多 ring / 含洞：洞内不撒点；BoundaryExit 不被洞边错误截断。
3. 极细长 province：不溢出、不退化成线。
4. n ≫ 容量：clearance 自适应收缩，不重叠（或显式 log 丢弃，不静默截断）。
5. province 缺失 fallback：回退 rect，不 panic。

### 7.6 稳定性 / 性能

1. 同输入多跑字节级一致（ETag 不抖）。
2. 大项目 region 构建 + 采样 + 路由有耗时上限（mask 缓存命中）。
3. GeoJSON 体积：删 symbolSeedRect/symbol 多边形后不增反降；断言 feature 数与体积量级不爆。

---

## 8. 风险与取舍

1. **degree 信号稀疏（真实风险，prompt 没提）**：`handler.go` 7/8 符号 degree=0。「越高 degree 越中心」在多数文件视觉梯度极弱，用户可能验收时觉得「没效果」。取舍：要么把排序键升级为复合重要度（degree + 是否容器 + memberCount + loc），要么向用户说清「degree 梯度只在 hub 文件可见」。建议前者，且 degree 仍为主权重。
2. **均匀 vs 稳定不可兼得的取舍**：5.1（向日葵+冻结）偏稳定，凹形里均匀度略逊；5.2（CVT）偏均匀但不稳定。已决策主选 5.1，因为 prompt 明确要 degree 增量稳定。要写进设计，别让实现者临时反悔。
3. **删网格路由的视觉连续性风险**：`newFileRouter` 的正交「街道」观感会变成 Gabriel 走廊折线。需在 1 个真实大文件上截图对比，确认不退化成蛛网。属于必须症状级验证项（live 截图，非单测绿）。
4. **凹形 BoundaryExit / 洞处理**：现 `rayProvinceExitDistance` 多环取最近交点，凹形+洞会错。新实现必须按「inside→outside 首次穿越」语义，并单测覆盖洞，否则换了模型还是错。
5. **mask 分辨率 vs 体积**：撒点用的 `gridN` 太高耗时、太低锚点贴格。复用 `symbolGridN=72` 量级即可；注意它只影响锚点不影响输出多边形（多边形层已死代码），体积风险低。
6. **前端**：schema 不变是硬要求。symbol Point、relEdge/bundle、segmentIds 全部保留字段，前端零改。若顺手删 `glyphScale`/seed 相关 prop，先确认前端无引用。
7. **缓存语义**：输出变但 `layoutVersion` 不变，ETag 走 body-hash（`map_geojson.go:145` 已处理），确定性破坏会让 304 发陈旧图——所以「撒点确定性」是正确性问题不是洁癖。

---

## 9. 明确禁止的补丁做法

沿用 prompt 的禁止清单（全部认可），并补充几条**这次核码新发现的**伪解：

1.（prompt）只把 `radialLayoutCenter` 改成 centroid/polylabel，其余不动——半径仍被 rect 限。
2.（prompt）只删 `pointInRect`，但仍用 `box` 算半径/margin/seed。
3.（prompt）调 `buildingRects` / `buildingWall` / `territoryCutoffMul`。
4.（prompt）针对 `handler.go` 特殊偏移、对均值回拉、先矩形布局再投影回 province。
5.（prompt）只改 symbol 不改 label/route anchor/gate/intra router。
6.（prompt）函数签名继续同时传 `box` 和 `province`。
7. **【新增】保留 `sl.seed` 喂 `newFileRouter`**：只要还走网格路由器，散点就被重新聚成伪网格，等于没改。必须删网格路由器。
8. **【新增】保留 `symbolSeedRect`**：它是为网格路由造的旧房间块，FileRegion 后无意义，留着就会有人拿 `box.W/H` 继续算尺寸，把 rect 模型带回来。
9. **【新增】用 centroid 当 VisualCenter**：凹形 province 的 centroid 可能贴边/出界，必须 pole of inaccessibility（升级 `ringInteriorPoint`）。
10. **【新增】复活 `computeSymbolTerritories` 去画符号多边形来「填满」**：它是已废的旧路线，会让 GeoJSON 体积回爆。正确做法是**复用它的 mask 栅格化原语**给撒点，而不是复活它的多边形输出。
11. **【新增】用非确定性来源撒点**（map 迭代序 / 时间 / 随机）：破坏 ETag/304，属于正确性 bug。

---

## 10. 建议实施顺序（垂直切片，一步到位但可落地）

每片都能独立 build + 测 + live 截图验收，避免大爆炸。

- **切片 0｜FileRegion 骨架 + 唯一构造点（不改行为）**
  新增 `FileRegion` 类型与 `buildFileRegions(territories.file, buildingRects)`，实现 `VisualCenter`(pole)/`Contains`/`BoundaryExit`/`mask`，复用 `ringInteriorPoint`、`computeSymbolTerritories` 的扫描线 mask。先只构造、不接线。单测几何合同（含凹形/洞/缺失 fallback）。

- **切片 1｜符号布局切到 FileRegion（核心，直接消症状）**
  `buildRooms` 改用 `region`；实现 5.1 向日葵（VisualCenter + Area 定 scale + BoundaryExit clearance + 冻结松弛）。删 `box` 参数、删 `symbolSeedRect`、改签名只收 region。补 7.1 回归 fixture + 7.3 分布测试 + 7.4 degree 稳定测试。**live 截图核对 `handler.go` 符号铺满 province。**

- **切片 2｜文件级路网切到 FileRegion**
  `buildRoadNetwork.endpoint`、`buildFileBackbones`、文件级 `gate` 全换 `region.VisualCenter` / `region.BoundaryExit`。补 7.2 gate/endpoint 合同测试。截图核对道路从省视觉中心出城。

- **切片 3｜文件内符号路由收敛到 backbone（删网格路由器）**
  用符号级 Gabriel backbone + `routeAlongBackbone` + `filletPolyline` 替换 `newFileRouter`；删 `fileRouter` 整套与 `roomRectsByFile`。schema 不变。截图核对文件内关系线不退化成蛛网/伪网格。

- **切片 4｜清理死代码 + 收口**
  确认 `computeSymbolTerritories` 多边形输出无引用后删除（保留被复用的 mask 原语，下沉到 `FileRegion`）；删 `symbolSeedRect`、旧 `arrangeSymbols*` 冗余入口。跑全量回归 + 体积/确定性测试 + 覆盖率棘轮。

- **（后续，不进本轮）社区级 gate polygon 化**
  用 `territories.pkg` 给社区 backbone 出城口。本轮显式不做，避免战线过长。

切片 0→1 落地即可消除用户当前看到的「偏左下」症状；2→4 才能保证「下一轮不会变成路网从旧矩形出发」。建议至少做到切片 2 才算闭环，切片 1 单独上会留 P1 路由偏移。
