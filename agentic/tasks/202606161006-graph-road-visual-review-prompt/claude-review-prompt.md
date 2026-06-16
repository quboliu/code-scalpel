# Claude Review Prompt：图谱地图隐式边线路网美化与路由算法评审

你现在要评审 Code Scalpel 的图谱地图模块，不要直接写代码。请先基于现状、用户需求和已有架构约束，输出诊断、候选方案、推荐方案、风险、验证方法，以及是否需要升级 ADR。

## 背景

项目：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`

用户正在关注页面：

```text
http://192.168.67.3:3000/codesets/[xx]/graph
```

这是 Code Scalpel 的代码地图/知识图谱地图模块。当前视觉范式已经从普通节点图转向“地图化”：

- package / directory 近似地图中的区域、岛屿或城区；
- file 是 package 区域内的子色块；
- symbol 是文件区域内的符号节点；
- 关系边不应是独立 focus 线，而应复用统一 Road Network；
- 点击 symbol / file / package 时，高亮当前实体相关的一跳路网。

参考项目：

```text
https://anvaka.github.io/map-of-github/#6.37/-8.302/5.847
```

用户喜欢“地图感”和“整体空间结构”，但当前我们自己的隐式边线观感仍然不够自然。

## 用户最新需求

当前整张图上会有很多隐式边线。这些边线看起来像一道道光纤细线、玻璃丝，过于直、硬、密，不够美观。

用户希望先不要急着给出最终方案或写代码，而是请你评审现状并给出建议。

用户表达的目标包括：

1. 边线形态更自然一点，该拐弯的地方可以拐弯。
2. 不要所有边都直来直去。
3. 线条可以更柔和一些。
4. 密集关系背后的连接线应更像“路网”或“流线”，不是大量直线毛线。
5. 不能只做假美化，仍然要保持关系语义和现有统一路网架构。

## 已有关键架构决策

请先阅读：

```text
docs/adr/0023-graph-map-visualization.md
docs/adr/0024-unified-graph-road-network.md
docs/adr/0025-graph-map-file-region-geometry.md
CONTEXT.md
```

尤其是 ADR 0024，核心约束如下：

1. Road Network 是边在地图上的唯一表达载体。
2. 点击态不能再画一套独立 focus line；如果线难看，应修路网本身。
3. RoadSegment 是最小高亮单位。
4. RelationshipPath 是关系归属事实源。
5. symbol / file / package 点击共用同一路网模型。
6. 符号级与文件级道路是同一关系路径的不同 LOD 表达。
7. 方向属于 RelationshipPath，不应硬编码在共享 RoadSegment 上。
8. 信息框应读取同一事实源。

所以请不要建议“保留底层路网，再点击时另画一套漂亮连线”作为最终架构。可以把它作为过渡风险提出来，但不能作为推荐目标方案。

## 当前实现入口

后端路由和 GeoJSON 生成主要看：

```text
pkg/api/graph/map_geojson.go
pkg/api/graph/map_router.go
pkg/api/graph/map_router_test.go
pkg/api/graph/map_symbol_layout.go
pkg/api/graph/map_file_region.go
pkg/api/graph/map_territory.go
```

前端 MapLibre 渲染主要看：

```text
web/app/src/app/(dashboard)/codesets/[id]/graph/map/page.tsx
web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx
web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts
web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/GraphInfoPanel.tsx
web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/FocusSubgraph.tsx
```

相关任务历史：

```text
agentic/tasks/202606130151-graph-map-visualization/
agentic/tasks/202606152155-graph-focus-edge-routing/
agentic/tasks/202606152228-graph-road-network-glossary/
agentic/tasks/202606152316-unified-road-highlight/
agentic/tasks/202606160042-symbol-road-anchor/
agentic/tasks/202606160310-graph-file-region-implementation/
agentic/tasks/202606160410-graph-symbol-clearance/
agentic/tasks/202606160552-symbol-core-reveal-zoom/
```

## 当前实现的初步观察

请不要假设当前完全是直线实现。已有代码里其实已经有一些路由/捆绑能力：

1. `pkg/api/graph/map_geojson.go`
   - `buildRouteCtx()` 构建社区级 backbone 和每社区文件级 backbone；
   - `buildRoadNetwork()` 为 `highway`、`street`、`local` 生成道路；
   - 跨社区边尝试沿社区 backbone 路由；
   - 同社区文件边尝试沿文件 backbone 路由；
   - 缺少可用骨架时回退为 `src -> dst` 直线；
   - `routeAlongBackbone()` 会生成折线：源点、沿途 gate 点、目标点。

2. `pkg/api/graph/map_router.go`
   - 文件内 symbol 关系已有正交网格路由器；
   - 会构造信道格点；
   - 每条关系沿格点 Dijkstra；
   - 共享段会累加 flow，形成 bundling；
   - 已有 `filletPolyline()` 做拐点圆角采样；
   - 文件内 bundle 段会输出 `roadSegmentId` 等属性供高亮。

3. `web/.../style.ts`
   - 已有 `road-highway`、`road-street`、`road-local`；
   - 已有 `road-bundle-cross` 和 `road-bundle-intra`；
   - 使用 `line-cap: round`、`line-join: round`；
   - 线宽按 zoom / flow 变化；
   - 点击态已有 `road-bundle-highlight-*`，按 `roadSegmentId` 高亮；
   - 但文件里也还有一些遗留注释或 dormant focus source 相关代码，需要你评审是否真实参与渲染和是否违反 ADR 0024。

## 当前问题描述

用户肉眼看到的核心问题不是“完全没有路由算法”，而是最终视觉仍然像大量玻璃丝或光纤直线。可能原因包括但不限于：

1. 宏观 `highway/street/local` 的几何仍有大量长直段或 `src -> dst` 兜底直线。
2. backbone gate 路由虽然是折线，但过于几何化、机械化，缺少自然弯曲或缓和。
3. `street/local/cross bundle/intra bundle` 多层 LOD 在某些 zoom 同时可见，造成线网叠加过密。
4. `road-bundle-cross` 或 `road-bundle-intra` 的 flow / opacity / width 视觉参数可能过强，让背景线抢戏。
5. arrow 层可能增加杂乱感。
6. `LineString` 的折线采样不足，`line-join: round` 只能圆角，不能把长直线变自然曲线。
7. 路由只考虑拓扑/骨架，不够考虑避让 package/file 色块边界、道路汇合、视觉流线和屏幕空间密度。
8. 公共路段 segment 化和 RelationshipPath 归属可能还不够彻底，导致常显路网和点击高亮的语义/形态没有完全统一。

请你通过读代码判断哪些猜测成立，哪些不成立。

## 需要你输出的内容

请按以下结构输出评审结果：

### 1. 现状复盘

说明当前边线/道路从数据到渲染的真实链路：

- 原始关系从哪里来；
- 如何变成 `EdgeRoutes` / `RelEdge`；
- 如何变成 `highway/street/local/bundle`；
- 哪些是常显路网；
- 哪些只用于点击高亮；
- 是否还有独立 focus line 残留；
- 哪些层在什么 zoom 显示；
- 哪里会回退成直线。

### 2. 根因判断

明确解释为什么用户会看到“密集玻璃丝/光纤直线”的观感。

请区分：

- 几何算法问题；
- LOD/显隐策略问题；
- 视觉样式问题；
- 数据密度问题；
- ADR 0024 落地不完整问题；
- 旧实现残留问题。

### 3. 候选方案

至少给出 3 个层级不同的方案：

1. 小改视觉参数方案：例如 opacity、width、arrow、zoom 阈值、line blur 等。
2. 中改路径几何方案：例如 spline/Bezier/Chaikin smoothing、圆角折线、曲线路由、兜底直线替换成轻量弯曲路径。
3. 大改路由算法方案：例如 hierarchical edge bundling、force-directed edge bundling、metro-map style routing、obstacle-aware routing、corridor graph、screen-space bundling、分层 LOD road artifact。

每个方案请说明：

- 改动范围；
- 对 ADR 0024 的兼容性；
- 是否会破坏点击一跳高亮；
- 是否会破坏 RelationshipPath / RoadSegment 归属；
- 性能风险；
- 视觉收益；
- 验证方式；
- 是否适合作为一步到位方案。

### 4. 推荐方案

请给出你认为最适合本项目的推荐方案。

要求：

- 不要只是“把直线改成曲线”；
- 要解释它如何保持统一 Road Network；
- 要解释如何处理公共主路、支路、接入桩、文件内边、跨文件边、跨 package 边；
- 要解释如何支持点击高亮；
- 要解释是否需要后端产物结构升级；
- 要解释前端 MapLibre 图层如何调整。

### 5. 数据契约建议

请判断当前 GeoJSON 是否足够，还是需要引入更明确的数据结构，例如：

```text
RoadSegment {
  segmentId
  geometry
  roadClass
  scope
  flow
  dominantRel
  source/target? or endpoint refs?
}

RelationshipPath {
  relId
  sourceSymbolId
  targetSymbolId
  sourceFileId
  targetFileId
  relType
  direction
  segmentIds[]
}
```

如果当前已有类似字段，请指出已有程度和缺口。

### 6. 验证方案

请提出具体可执行验证，包括：

- 后端单测：几何确定性、segmentId 稳定性、路径归属完整性；
- 前端 style contract test；
- Playwright/Puppeteer 截图验证；
- 不同 zoom 层级截图；
- 点击一个 symbol 后只高亮一跳相关 RoadSegment；
- 视觉评审基准：哪些截图场景应作为 golden symptom。

### 7. ADR / 文档建议

判断是否需要：

- 更新 ADR 0024；
- 新增 ADR “Road Geometry / Edge Bundling Algorithm”；
- 更新 `CONTEXT.md` 术语；
- 新增任务文档。

请明确应该记录哪些不可逆决策。

## 输出风格要求

- 请用中文输出。
- 先评审，不要写代码。
- 结论要清晰，不要泛泛谈“美化线条”。
- 如果你认为用户的直觉是对的，请说明为什么。
- 如果你认为现有实现已有一部分正确方向，也请指出，不要推倒重来。
- 最终要能帮助 Codex 决定下一步怎么做。
