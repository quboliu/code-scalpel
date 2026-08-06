# Claude 设计评审 Prompt：Graph Map 文件内符号布局与统一几何模型

你是 Code Scalpel 项目的代码设计评审者。请读取本 prompt 中的全部上下文，必要时只读检查仓库代码。不要修改业务代码。请把你的评审结果写入本目录下的 `claude-review-output.md`。

仓库路径：

```text
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
```

本 prompt 所在目录：

```text
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202606160205-symbol-layout-diagnosis/claude-review
```

建议输出文件：

```text
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202606160205-symbol-layout-diagnosis/claude-review/claude-review-output.md
```

## 任务背景

Code Scalpel 的前端图谱页面：

```text
http://192.168.67.3:3000/codesets/[id]/graph
```

这个页面把代码仓库渲染成类似 map-of-github 的地图。当前用户重点关注 graph map 模块中的文件色块、文件内符号节点、符号/文件关系路网。

用户当前明确要求：

1. 每个文件色块中的符号节点必须从该文件色块的中心向四周自由、均匀扩散。
2. 符号的连接数 degree 越高，越应该靠近文件色块中心。
3. 这里的“文件色块”指用户最终看到的不规则 file province，而不是旧的矩形 `buildingRects[file]`。
4. 不要局部补丁，不要继续在错误模型上叠修正；要彻底解决。

用户原话重点：

```text
必须升级布局算法，务必要求从色块的中间往四周均匀扩散，身上的连接数越多的越往中间放。
不要求最小改动，而是要求最佳实现和一步到位，改动可以大。
不要缝缝补补，修修改改，屎上加屎。
```

## 已出现的问题症状

截图：

```text
/home/quboliu/WorkSpace/DataVolume/pics/PixPin_2026-06-16_13-59-01.png
```

截图中 `api/project/handler.go` 是一个较大的不规则文件色块，但该文件内的符号节点集中在色块偏左下方，而不是围绕可视色块中心向四周均匀铺开。

这不是单纯前端显示错觉。已经通过后端 GeoJSON 数据量测确认，符号坐标本身就偏左下。

对 `handler.go` 的实际测量结果：

```text
file: /tmp/job-01d1c0cd-15f4-478f-bf5f-0ec38aff3abb-1281584638/source/pkg/api/project/handler.go
symbolCount: 8
province bbox: [-0.1597103, -0.3714746, 0.5204901, 0.1146993]
province bbox center: [0.1803899, -0.12838765]
province centroid: [0.1632310505272676, -0.13899613207382777]
symbol average: [0.08878225000000001, -0.29058315]

ranked symbols:
- NewHandler, Function, degree=1, rank=0, center=[0.0824403,-0.2948401]
- Handler, Struct, degree=1, rank=1, center=[0.1057702,-0.278712]
- List, Method, degree=0, rank=2, center=[0.0487744,-0.3159986]
- Update, Method, degree=0, rank=3, center=[0.0412458,-0.2707109]
- Get, Method, degree=0, rank=4, center=[0.1300693,-0.3256137]
- Delete, Method, degree=0, rank=5, center=[0.0883439,-0.3296507]
- Create, Method, degree=0, rank=6, center=[0.1344917,-0.255449]
- RegisterRoutes, Method, degree=0, rank=7, center=[0.0791224,-0.2536902]
```

结论：province 的视觉中心大约在 `[0.16, -0.14]` 附近，但符号集中在 `[0.09, -0.29]` 附近，明显偏左下。

## 当前 HEAD 与相关变更

当前 HEAD：

```text
760cec19 feat(graph): 按连接度重排文件内符号
```

这个提交已经做过一版符号布局升级：

1. 计算符号 degree。
2. 按 degree 降序排序，高 degree rank 更靠前。
3. 从一个中心点向外做候选点扩散。
4. 试图让高连接符号更靠中心。

但是这次升级没有真正解决“以可视不规则文件色块为布局域”的问题。

## 关键代码路径

请重点审查这些文件：

```text
pkg/api/graph/map_geojson.go
pkg/api/graph/map_symbol_layout.go
pkg/api/graph/map_territory.go
pkg/api/graph/map_router.go
pkg/api/graph/map_geojson_test.go
```

### `buildRooms` 仍使用旧矩形作为符号布局空间

位置：

```text
pkg/api/graph/map_geojson.go:1080
pkg/api/graph/map_geojson.go:1131
pkg/api/graph/map_geojson.go:1147
```

当前逻辑摘要：

```go
func buildRooms(
    buildingRects map[string]layout.Rect,
    symbolsByFile map[string][]csneo4j.ProjectSymbol,
    relEdges []csneo4j.RelEdge,
    membership map[string]string,
    fileProvinces map[string][][][2]float64,
    proj projection,
    rc *routeCtx,
) ([]geoFeature, int) {
    ...
    box := insetRect(buildingRects[file], buildingWall)
    ...
    sl := arrangeSymbolsByDegreeInProvince(syms, membership, degreeBySymbol, box, fileProvinces[file])
    ...
}
```

这意味着符号主布局空间仍是 `buildingRects[file]` 的内缩矩形，而不是用户看到的最终 file province。

### `radialLayoutCenter` 优先使用旧矩形中心

位置：

```text
pkg/api/graph/map_symbol_layout.go:294
pkg/api/graph/map_symbol_layout.go:299
```

当前逻辑摘要：

```go
func radialLayoutCenter(box layout.Rect, province [][][2]float64) (point2, bool) {
    boxCenter := point2{x: box.CenterX(), y: box.CenterY()}
    if len(province) == 0 {
        return boxCenter, false
    }
    if pointInProvince(boxCenter, province) {
        return boxCenter, true
    }
    if c, ok := largestRingCentroid(province); ok && pointInRect(c, box) && pointInProvince(c, province) {
        return c, true
    }
    if c, ok := nearestPointInProvinceWithinBox(boxCenter, box, province); ok {
        return c, true
    }
    return boxCenter, false
}
```

只要旧矩形中心在 province 内，就直接使用旧矩形中心。对于“province 已经向上/向右扩张，但旧矩形中心仍在 province 内”的情况，这会稳定地产生偏移。

### 候选点仍被旧矩形限制

位置：

```text
pkg/api/graph/map_symbol_layout.go:241
pkg/api/graph/map_symbol_layout.go:258
pkg/api/graph/map_symbol_layout.go:261
```

当前逻辑摘要：

```go
func centerOutCandidate(center point2, theta, frac, margin float64, box layout.Rect, province [][][2]float64, useProvince bool) point2 {
    dx, dy := math.Cos(theta), math.Sin(theta)
    limit := rayRectExitDistance(center, dx, dy, box)
    if useProvince {
        if d := rayProvinceExitDistance(center, dx, dy, province); d > 0 && d < limit {
            limit = d
        }
    }
    ...
    return clampPointToRect(p, box)
}

func validSymbolPoint(p point2, box layout.Rect, province [][][2]float64, useProvince bool) bool {
    if !pointInRect(p, box) {
        return false
    }
    return !useProvince || pointInProvince(p, province)
}
```

也就是说，province 只是旧矩形内的裁剪条件，不是完整布局域。

### 可视 file province 来自 territory 算法

位置：

```text
pkg/api/graph/map_territory.go
```

核心逻辑：

```go
func computeTerritories(buildingRects map[string]layout.Rect, pkgOfFile map[string]string) territoryResult
```

它通过栅格 Voronoi 生成可视色块：

1. 每个 grid cell 归属最近的 building rect/file。
2. 文件级结果是 `territoryResult.file`。
3. 包级结果是 `territoryResult.pkg`。
4. `file province` 可能远大于原始 `buildingRects[file]`，并向任意方向扩张。

这就是“用户看到的文件色块”和“符号布局使用的旧矩形”分裂的源头。

### 路由也仍带旧矩形模型

子代理评审指出，路由层也还使用旧矩形：

```text
pkg/api/graph/map_geojson.go:655   buildRouteCtx 接收 buildingRects
pkg/api/graph/map_geojson.go:677   路端点取 rect center
pkg/api/graph/map_geojson.go:912   文件骨架从 rect 建
pkg/api/graph/map_geojson.go:951   gate 用 rectExit
pkg/api/graph/map_router.go:55     newFileRouter 假设房间矩形有行列/gap
```

因此，如果只改 symbol layout，不改路由，下一轮问题会变成：

1. 符号位置看似对了，但文件路网仍从旧 rect center 或旧 rect edge 出发。
2. 跨文件边、文件级路网、符号级路网锚点不一致。
3. 文件内关系边在自由分布节点之间仍套旧网格 router，容易出现绕远、奇怪折线、伪网格。

## 我方根因判断

核心根因：

```text
可视几何和布局几何分裂。
```

展开来说：

1. 用户看到的不规则文件色块是 `territories.file[file]`。
2. 符号布局主空间却是 `buildingRects[file]` 的内缩矩形。
3. `degree` 当前只影响排序，不改变空间模型。
4. 当前“中心向外扩散”是从旧矩形中心出发，并在旧矩形内扩散。
5. 因此它不是在整个不规则 file province 内做面积感知、中心向外、自由均匀撒点。

所以当前实现不能满足用户要求。

## 子代理第一轮诊断结论

第一轮子代理只读诊断结论摘要：

```text
当前算法如何选中心：
buildRooms 先用 box := insetRect(buildingRects[file], buildingWall) 作为符号布局主空间，再把 territories.file[file] 作为 province 传入。

中心选择：
- 无 province：用 box.CenterX/Y。
- 有 province 且 box 中心在 province 内：仍用 box 中心。
- 否则才尝试最大 ring 的面积质心，但必须同时在 box 和 province 内。
- 再不行，用 nearestPointInProvinceWithinBox 找离 box 中心最近的省内点。
- 候选符号点仍必须 pointInRect(box)，所以不会扩散到 buildingRects[file] 内缩矩形之外。

degree 只决定排序：degree 高的 symbol 排前，rank 0 直接放在上述中心；后续按 rank 从中心向外尝试候选点。

根因排序：
1. 可视文件色块和符号布局空间不是同一个东西。
2. 中心不是不规则色块视觉中心。
3. “均匀扩散”只是在矩形内局部扩散。
4. 少量可见 symbol 会让局部簇更明显，但不是主因。

是否与 degree 改动有关：
degree 改动可能改变簇内排列，但不是符号整体偏左下的核心原因。
```

## 子代理第二轮设计评审结论

第二轮子代理评审结论为“部分赞同”。

评审认为：

```text
根因判断基本成立：可视 file province 和符号布局/路由使用的几何事实源分裂。
我方方案方向正确，但还不够收口，尤其是路由、symbol seed rect、fileRouter 这几处仍可能把旧矩形模型带回来。
```

主要发现：

### P0：符号布局仍被旧矩形硬限制

`buildRooms` 用 `insetRect(buildingRects[file], buildingWall)` 生成 `box`，随后传给布局。`centerOutCandidate` 先算 `rayRectExitDistance`，再 `clampPointToRect`，`validSymbolPoint` 还要求 `pointInRect`。所以 province 只是在旧矩形内做裁剪，不是布局域。

### P0：中心点逻辑会优先选旧矩形中心

只要 `boxCenter` 在 province 内就直接返回。真实失败场景里，可视 province 很大，旧矩形中心落在 province 内但偏左下，这正好解释 `handler.go` 的符号均值偏移。

### P1：路由仍是矩形世界观

`buildRouteCtx` 接收 `buildingRects`；路端点取 rect center；文件骨架从 rect 建；gate 用 `rectExit`。只改 symbol layout 会留下下一轮“道路/焦点线从旧矩形出发”的偏移。

### P1：当前 intra file router 和自由均匀扩散有结构冲突

`newFileRouter` 假设房间矩形有行列/gap。若改成 Poisson/blue-noise 自由散布，现有网格路由会退化或产生伪网格。彻底方案必须同时重做文件内关系路由图，不能只重排节点。

### P2：现有测试没覆盖真实失败形态

现有测试中的 `box` 与 `province` 基本同域，无法捕获“province 远大于旧 rect、box center 仍在 province 内但偏离 visual center”的 bug。

## 当前拟定的彻底方案

不要修补 `radialLayoutCenter`，不要只删 `pointInRect`，不要调参数。需要重建几何事实源。

### 1. 引入强制性的 `FileRegion`

新增统一几何模型，例如：

```go
type FileRegion struct {
    FileID string
    Rings [][][2]float64
    BBox layout.Rect
    Area float64
    Centroid point2
    VisualCenter point2
    LabelAnchor point2
    RouteAnchor point2
    // 方法或缓存：
    // Contains(p point2) bool
    // DistanceToBoundary(p point2) float64
    // BoundaryExit(from, toward point2) point2
    // InteriorSamples(seed string, n int) []point2
}
```

原则：

1. `FileRegion` 来自最终可视 `territories.file[file]`。
2. `buildingRects[file]` 只作为生成 territory 的种子，以及 province 缺失时的兜底。
3. 一旦 `FileRegion` 存在，符号布局、label、路由锚点、boundary gate、点击命中，都应以它为事实源。

### 2. 替换调用边界，而不是追加辅助参数

要避免继续让旧矩形回流。

应该把接口改成类似：

```go
buildRooms(..., regions map[string]FileRegion, ...)
arrangeSymbolsInRegion(..., region FileRegion)
buildRouteCtx(..., regions map[string]FileRegion, ...)
buildRoadNetwork(..., regions map[string]FileRegion, ...)
```

避免继续出现：

```go
arrangeSymbolsByDegreeInProvince(..., box, province)
```

因为 `box + province` 这个签名本身就暗示两个几何事实源并存。

### 3. 符号布局改成 polygon-aware

算法方向：

1. 对 file province 计算 visual center。
2. 在整个 polygon 内生成 deterministic blue-noise / Poisson / Lloyd 风格候选点。
3. 候选点必须在 polygon 内，并与边界保持足够 clearance。
4. 候选点按到 visual center 的距离分层或排序。
5. 符号按 degree 降序排序，高 degree 分配靠中心的候选点。
6. 同 degree 使用稳定 tie-break：kind priority、LOC、startLine、name、ID。
7. 低 degree 向四周扩散，但保持均匀和最小间距。

### 4. `symbolSeedRect` 也要脱离旧矩形

当前 `symbolSeedRect` 基于 `box.W/H` 和 `box.Area`。这也会把旧矩形模型带回来。

应该改成：

1. 尺寸基于 `region.Area / symbolCount`。
2. 尺寸受局部 boundary clearance 限制。
3. 不允许 seed rect 或 glyph 半径穿出 province。
4. 如果只需要路由种子，seed rect 应该是围绕真实 symbol anchor 的小 clearance 区，而不是旧房间布局块。

### 5. 路由也必须用 `FileRegion`

跨文件/文件级路网：

1. 文件节点中心应来自 `FileRegion.RouteAnchor` 或 `VisualCenter`。
2. 出入口 gate 应来自 `FileRegion.BoundaryExit`，不再使用 `rectExit`。
3. 如果需要 bbox，只能用于空间索引，不能作为几何边界。

文件内路由：

1. 旧 `newFileRouter` 假设矩形房间行列/gap；这和自由符号分布冲突。
2. 应改成 region 内部路由图：
   - 节点：symbol anchors、interior samples、boundary/gap anchors。
   - 边：在 region 内可通行的线段/折线。
   - 约束：避开 symbol badge clearance，尽量不穿出 file province。
3. GeoJSON schema 可以保留，但路径生成应换成 region-aware。

## 必须补充的测试与验收

### 回归 fixture

构造一个 file province 明显大于旧 building rect，且旧 box center 仍在 province 内但偏离 visual center 的 case。

断言：

1. 当前旧算法会失败。
2. 新算法中 rank0 接近 `FileRegion.VisualCenter`。
3. 至少部分符号能落在旧 rect 外。

### 几何合同测试

1. 所有 symbol anchor 必须在 file province 内。
2. 若前端 glyph 有半径，anchor 到边界距离必须大于 glyph radius。
3. route gate 必须落在真实 province boundary 或 boundary 附近。
4. route endpoint 必须贴近真实 symbol anchor / file route anchor。

### 分布测试

当 symbol 数量足够时：

1. 符号均值到 visual center 的距离低于阈值。
2. 角向分布不能集中在单侧。
3. 网格覆盖率或 radial ring 覆盖率达标。
4. 不应系统性偏向旧 rect。

### degree 测试

1. degree 高的 symbol 的中心距离整体更小。
2. 同 degree 的排序稳定。
3. 增删低 degree symbol 不应大幅移动高 degree anchors。

### 特殊 polygon 测试

1. 凹多边形，centroid 可能落在外部。
2. 多 ring / 多岛 province。
3. 极细长 province。
4. symbol 数量远大于可用面积。
5. province 缺失时的 fallback。

建议默认策略：多岛 province 使用 largest island 布局，除非产品明确要求跨岛分配。

### 稳定性与性能测试

1. 同输入多次输出应稳定，最好字节级一致。
2. 大项目下 region 采样、路由、GeoJSON 生成耗时有上限。
3. GeoJSON 体积不能不可控增长。

## 明确应该避免的补丁式做法

这些做法属于继续打补丁，应避免：

1. 只把 `radialLayoutCenter` 从 box center 改成 centroid 或 polylabel。
2. 只删除 `pointInRect`，但继续用 `box` 算半径、margin、seed size。
3. 调大 `buildingRects`。
4. 调 `buildingWall`。
5. 调 `territoryCutoffMul`。
6. 针对 `handler.go` 做特殊偏移修正。
7. 对符号均值做回拉。
8. 先矩形内布局，再把点投影/拉回 province。
9. 只修 symbol，不改 file label、route anchor、backbone gate、intra router。
10. 继续让函数签名同时传 `box` 和 `province`。

## 请你输出的评审内容

请将结果写入：

```text
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202606160205-symbol-layout-diagnosis/claude-review/claude-review-output.md
```

请按以下结构输出：

```markdown
# Claude 评审输出：Graph Map 统一几何模型

## 1. 总体结论

赞同 / 部分赞同 / 反对，并说明原因。

## 2. 根因判断

确认或修正“可视几何和布局几何分裂”这个判断。请指出是否还有更底层根因。

## 3. 对 `FileRegion` 方案的评审

判断这个方案是否足够彻底，哪些地方还不够。

## 4. 推荐架构边界

明确哪些函数、模块、数据结构应该迁移到 `FileRegion`，哪些地方可以保留 `buildingRects`。

## 5. 推荐算法

给出你建议的 polygon-aware symbol layout 算法。请兼顾确定性、性能、degree 中心优先、均匀扩散、凹多边形、多岛情况。

## 6. 路由方案

说明跨文件路由、文件级路网、文件内 symbol 路由应该怎么统一到同一几何模型。

## 7. 测试与验收

列出必须测试，以及每类测试应该断言什么。

## 8. 风险与取舍

包括性能、稳定性、视觉连续性、GeoJSON 体积、复杂 polygon、前端渲染等风险。

## 9. 明确禁止的补丁做法

列出哪些实现看似快，但会继续把系统带回旧问题。

## 10. 建议实施顺序

给出一步到位但可落地的垂直切片顺序。
```

请保持工程评审口吻，直接指出问题，不需要客气。不要写泛泛而谈的建议。
