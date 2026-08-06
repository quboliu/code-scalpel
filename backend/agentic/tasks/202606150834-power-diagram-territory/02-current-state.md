# 02 现状分析：当前栅格法分区管线

## 关键路径

`computeMapGeoJSON` →（4 个 Neo4j 并行读：几何/符号/调用边/成员关系）→ `buildMapGeoJSON`
（`pkg/api/graph/map_geojson.go:225`）→ `computeTerritories`（`pkg/api/graph/map_territory.go:42`）。

`buildMapGeoJSON` 内的关键准备（`map_geojson.go:259-280`）：

- `pkgOfFile`：文件→包（PackageID 空则 `path.Dir` 兜底）。
- `pkgColor := pkgColors(allPkgs)`：顶层目录色系配色。
- `buildingRects := arrangeBuildings(...)`：文件矩形（嵌套 treemap，位置来自固化布局，面积∝LOC 分档）。
- `slByFile / symRectsByFile / groupOfByFile`：每文件 `arrangeSymbols(syms, membership, box)` → 符号种子矩形 +
  符号→组（`C:容器` / `G:kind`），面积∝LOC，**语言无关**（容器聚合走统一 IR membership）。
- `territories := computeTerritories(buildingRects, pkgOfFile, symRectsByFile, groupOfByFile)`。

下游消费（契约，必须保持）：

- district 要素：遍历 `territories.pkg`，每包按岛 emit Polygon + 标签（`islandId/islandCount/spread/color`）。
- building 要素：遍历文件，用 `territories.file[fileId]`（MultiPolygon），缺失回退矩形；文件名标签落子块内。
- `buildRooms(..., territories.symbol, territories.container, ...)`：符号房间 + 容器区 + 各自标签。

## 现行 `computeTerritories`（单网格统一派生四级）

`map_territory.go` 全文 679 行。核心流程：

1. **建文件矩形索引 `frects`** + 全局符号索引 `syms`（含所属文件/容器），bbox 外扩 cutoff。
2. **粗网格 `coarseFile[]`（N=340）**：每格 `cell→file`：先 rect-claim（落在某文件矩形内）→ 否则
   最近文件中心；**距最近文件 > cutoff → -1 海洋**（`territoryCutoffMul=2.6`）。
3. **形态学闭合（Track-1，仅存在于 fix/intra-package-fill 分支）**：回填同包内凹海格。本根治分支不含此段。
4. **细网格 `cellSym[]`（粗×K=4）**：file 由粗格上采样；file 内 `cell→symbol`（rect-claim + 最近符号中心，
   限本文件符号，**无 cutoff** → 文件内被符号填满）。
5. **四级边集**（symEdges/contEdges/fileEdges/pkgEdges）：扫格子，邻格归属不同则记一条边（共用角点 cornerID）。
6. **共享简化 + 统一 Chaikin**：`sharedKeepSet`（共享角点图上决定保留哪些点，两侧丢同一批点 → 无缝）→
   `reconstructChaikin` ×4（chainEdges 链环 → 过滤 keep → Chaikin）。

辅助函数（**可复用**，与分区算法解耦）：`chainEdges`（边集链成闭环）、`chaikinClosed`（闭环切角平滑）、
`ringInteriorPoint`/`ringCentroid`/`pointInRing`/`distPointToRing`/`distPointSeg`（标签锚点/几何）、
`ringArea`/`ringWidthWorld`/`labelMinZoom`（标签优先级/最小 zoom）。

## 已知问题（根因）

- **缝的来源**：第 2 步 cutoff 在文件粒度施加，同包两文件靠近包边缘处 → 中间格"距两文件都 > cutoff" →
  误判海洋 → 三角楔子。修前几何 gap ~1%；Track-1 形态学闭合压到 0.44%（仍非 0）。
- **非平铺算子**：最近邻 + cutoff 删面积，不保证子块并集 = 父块。
- **面积近似**：nearest-neighbor 让面积只是大致随种子矩形，非严格 ∝ LOC。
- **分辨率受限**：N=340 粗格 → 海岸线楼梯感，靠 Chaikin 掩盖；小符号可能欠采样。

## 为什么栅格法无法满足硬标准（调研结论）

power diagram 这类**平面分区算子**裁剪到父块后，子块并集严格等于父块（by construction）；
栅格 + cutoff 是"按距离删格"，本质上不是平铺。即便去掉 cutoff（研究的 Backup B2，即方案②），栅格仍
受分辨率限制、无真正面积控制。用户选 ① 正是要 power diagram 的"精确面积 + 分辨率无关清晰海岸线"。

## 上下游影响

- 上游：worker 固化布局（文件位置 + Louvain 社区）不变；`arrangeBuildings`/`arrangeSymbols` 不变（继续产种子矩形 + LOC 面积）。
- 下游：`buildMapGeoJSON` 及前端不变（`territoryResult` 契约不变）。
- 测试：`TestComputeTerritories` / `TestComputeTerritoriesUnified` / `TestBuildRooms` 需适配（断言更强：精确平铺）。
