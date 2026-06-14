# 03-设计：包级淡色块围合（空间组织单元 社区→包）

## 需求

对齐设计图 `图样式/`：每个包（api/agent/graph/web）= 一个带标签的淡色圆角框，把该包文件卡片围起来。
用户拍板「按包重新布局（读时）」。

## 现状取证（决定性数据，dogfood 971fb8c1）

- 93 包 vs 153 Louvain 社区。**41/93 包跨多社区**（`internal/bootstrap` 跨 29、`internal/models` 跨 29、`pkg/agent` 跨 17）。
- 按包画 naive 包围盒 → **34.8% 包两两重叠** = 不可用。
- 根因：当前空间按 **Louvain 社区**（调用图聚类）组织，社区不尊重包边界，把同包文件打散。
- **结论**：要干净包框，必须把空间组织单元从社区换成包。

## 方案：synthetic community = package（最小改动）

关键洞察：现有读时管线（区块/路网/捆绑）**全部 keyed on `communityID` + `result.Communities`**。
只要造一个"按包分组"的 result 视图——`Communities` = 包 treemap 区域、每个 node 的 `CommunityID` = 其包——
**下游所有逻辑（districts/backbone/roads/rooms/bundling）原样复用即变成包级**。无需逐个改下游。

### 嵌套 treemap（包→文件→符号）

1. `repackageLayout(result, blockByFile)`（新，读时）：
   - 每文件归包：`pkg = node.PackageID`，空则 `path.Dir(fileID)` 兜底。
   - 包权重 = 包内文件 `areaTierWeight(AreaTier)` 之和。
   - 合成世界 = 正方形，面积 = 总权重 × `AREA_PER_WEIGHT`（尺度不变：每权重单位固定面积 → 跨项目卡片大小一致、常量比例稳定）。
   - `squarifyTreemap` 把包打进世界 → 包区域 Rect（包间留 `packagePad`）。
   - 写回 `result.Communities = [{ID:pkg, Bounds:region, NodeCount:文件数}]`、每个 level2 node `.CommunityID = pkg`。
2. 既有 `arrangeBuildings`：在每个 community(=包) 区域内 treemap 文件 → building rects（嵌套第二层）。
3. 既有 `layeredLayout`/`buildRooms`：文件内符号街道网格（第三层，不变）。

### 下游自动变包级（零改）

- districts = communities = **包框**（淡色 + 包名标签 + 按包 colorIndex 上色）。
- backbone = 包区域中心 Gabriel 图 → **highways = 包间调用流量**（保留"高速=高频交互"语义，群组变包）。
- roads：street = 跨包文件边、local = 包内文件边。
- rooms cross 边沿包 backbone 走廊捆绑。

### 必要的点状改动

- `computeProjection`：改为**只按 Communities(=包区域) bounds 求 bbox**（包区域 tile 整个合成世界 = 全图范围）。
  否则会混入固化 Blocks/Nodes/EdgeRoutes 的旧力导坐标（已废）污染投影。
- 区标签：显示**短包名**（末 1-2 段，如 `agent`/`graph/neo4j`），非全路径。
- 颜色：`colorIndex(packageId)` 按包上色。

## 非目标 / 取舍

- 放弃 Louvain 社区做空间组织（宏观位置变包 treemap 网格）；社区数据仍在 Neo4j，地图不再用其空间。
- 路网仍**行为驱动**（真实调用流量），只是群组单元变包 → 保留"高速=高频交互"。
- 不动 worker、不重跑布局、纯读时派生、可回滚（删 repackageLayout 调用即复原社区版）。
- 包嵌套层级（pkg/agent vs pkg/agent/tools）先按**完整目录**各成一框（1 级），多级分组押后。

## 风险 / 回滚

- 尺度常量（districtInset56/streetPad44/buildingWall7）需与合成世界尺度匹配——`AREA_PER_WEIGHT`/`packagePad` 出图后视觉调参。
- 93 包 → 93 框（设计图仅 ~8，但本项目结构如此）；treemap 无重叠、LOD 远看大框近看文件/符号。10 色复用（同现状 153 社区）。
- 回滚 = 注释掉 `repackageLayout` 调用 + 复原 `computeProjection`。

## 验证

- Go：`repackageLayout` 单测（包分组/权重/区域无重叠/确定性）+ 全包回归。
- live：geojson district 数=包数、包框无重叠、文件落框内 0 越界；前端截图对照设计图（包框+标签+色），fail-closed bundle/label。
- 多维对抗 workflow 评审对照 `图样式/`。
