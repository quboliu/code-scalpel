# 02 现状分析：地图化 S1（后端地基）改造点

> 范围：只盘 S1 涉及的布局产线（cartogram 布局 + 路由 + 版本拆分 + 正确性契约），不含瓦片/前端。

## 一、现有布局管线结构

布局是 M7（ADR 0021）落地的「后端确定性布局」，纯 Go、无外部依赖、可单测。

- `pkg/graph/layout/`（纯算法层，无 DB）
  - `types.go`：`Compute` / `ComputeIncremental` 编排 + 数据模型（`Node`/`Edge`/`PositionedNode`/`Community`/`Result`/`IncrementalResult`）+ `layoutNodes`（当前布局：社区方格锚点 + 社区内 shelf-pack 文件矩形 + 文件内符号网格）+ `aggregateCommunityEdges`（社区对按语义类聚合计数）。
  - `louvain.go`：确定性 Louvain 社区检测（平局按节点 id 字典序，无随机源）。
  - `layout_test.go`：确定性回归（8 次跑结果 DeepEqual）、Louvain 平局、语义类映射。
- `pkg/graph/neo4j/layout.go`（持久化 + 编排接缝）
  - `LayoutPrecomputer.ComputeProjectLayout` / `ComputeProjectLayoutIncremental`：PG advisory lock 串行化 → `layout.Compute(Incremental)` → `WriteLayout`。
  - `layoutProvider`：分页从 Neo4j 读可视层节点/边（词表白名单过滤 AST 噪音）。
  - `WriteLayout`：UNWIND SET 节点 `layout_x/layout_y/community_id/layout_version`；`replaceCommunityAggregates` 重建 `LayoutCommunity` 节点 + `LAYOUT_COMMUNITY_EDGE` 关系。
  - `GetLayoutCommunities`（前端 L1 消费方）+ `readExistingLayout`（增量复用旧坐标）。

## 二、关键数据流（增量链）

```
analysis job 成功
  → worker：WriteIRIncremental（writer.go）三阶段写图，返回 IncrementalWriteStats{Added/Modified/RemovedNodeIDs}
  → worker.go:490 layoutChangeStats.LoadAndDelete(jobID) 取出 stats
  → ComputeProjectLayoutIncremental(projectID, analysisVersion, stats)
      → layout.ComputeIncremental(provider, previous, changeset, opts)
          · previous==nil → 全量
          · structuralPackageDelta > 阈值 → 全量
          · 否则：affectedCommunities(changeset) → composeIncrementalResult（受影响社区重排，其余冻结）
      → WriteLayout（原子改写当前 version 的坐标 + 社区聚合）
```

全量入口：`ComputeProjectLayout`（首次分析 / 手动重建，service.go:517）。

## 三、S1 改造点（对照 D3/D4/D5/D9/D10）

| 决议 | 现状 | S1 改造 |
| --- | --- | --- |
| D3 两级 cartogram | `layoutNodes` 是方格锚点 + shelf-pack + 符号网格，面积不承载信息、社区位置固定方阵 | 新增 squarified treemap（面积=符号数/行数，5 档量化）；社区地块面积内容驱动撑出；社区间保留 Louvain 相对方位、走廊宽度按跨区流量。产出三层世界坐标 + `level` + z3 锚点 |
| D4 网格 A* 路由 | 无逐边路由，仅 `aggregateCommunityEdges` 社区对计数 | 新增 routing grid + A*（转弯惩罚 + 并道偏移），8 方向量化 + 固定圆角；按社区分治 |
| D5 三段式道路 | 无 | 跨区边聚合为共享干道几何（粗细∝流量、固定匝道口）；每条文件级边=街道段→匝道→干道引用→匝道→街道段（存分段引用，整条折线按需组装） |
| D9 版本拆分 + diff 三档 | `layout_version` 单一字段=analysisVersion；增量链已有 changeset，但纯注解写入无独立版本概念 | 拆 `layout_affecting_version` / `annotation_version`；diff 三档（零变化→零动作 / 地块内 / 受影响社区 / <70% 重合度全图重绘 + 重绘事件标记），接到 `IncrementalChangeSet` 上 |
| D10 正确性契约 | `layout_test.go` 仅查确定性 | 新增「道路零穿楼 + 节点零重叠」固化时断言 + graphtest 契约测试 |

## 四、消费方兼容（不许丢功能）

- `GetLayoutCommunities`（前端 L1）依赖 `LayoutCommunity` 节点的 `anchor_x/y` 与 `LAYOUT_COMMUNITY_EDGE`——必须继续产出且语义不变。
- `WriteLayout` 节点属性 `layout_x/layout_y/community_id/layout_version`——保留，新增几何字段为增量扩展。
- `readExistingLayout` 增量复用——随 Result 扩展同步读回新字段。

## 五、存储选型（S1 落点，S2 切瓦片）

S1 富产物（FileBlock 矩形 / 社区 Bounds / 干道网络 / level / z3 锚点）落 Neo4j 现有布局存储的扩展结构：
- 节点属性增量扩展（`layout_level` / `layout_w` / `layout_h` / `area_tier`）。
- `LayoutCommunity` 增 `bounds_*`。
- 新增 `LayoutTrunk` 节点 + 关系承载共享干道几何（O(社区²) 量级，有界）。
- 逐边路由 S1 不落盘（O(边数)=百万级不可眼急持久化）：在内存 `Result` 产出 + 提供确定性 `RouteEdge` 组装器，S2 瓦片产线按 LOD 物化。理由：Neo4j 已是布局家，瓦片才是分发载体；干道共享 + 按需组装 = 存储有界、符合 D5「存分段引用」字面。
