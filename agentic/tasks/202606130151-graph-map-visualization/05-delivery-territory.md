# 05-交付：平滑有机色块地图（territory）—— 从"方框"到"真地图"

## 背景（用户惩戒级反馈）

用户重申唯一核心目标 = **对人类友好、漂亮精美、勾起探索欲**。Agent 侧本就 trivial（图数据库 +
Cypher/算法 via API，不看 UI），所以**可视化 100% 为人、美是第一性**。
矩形包框（treemap 平铺 / force 散布）"丑得要命、没探索欲" → 推翻。

## 诊断（关键认知）

- 远视图历来都是**散落小矩形 + 线网**（电路图/node-link），从不是地图——不管按社区还是按包。
- 用户喜欢的"上一版地图形态"其实是**中/深景**（街道+卡片）；远景从未漂亮过。
- 真地图（Google Maps / `anvaka/map-of-github`）**没有矩形**：平滑有机色域（海岸线边界）+ 柔填 + 路网很淡。

## 方案：复用调用图力导向地基，只换"区域怎么画"

地基不动（worker 力导向 + Louvain 社区已固化）。只把 district 从矩形换成平滑 territory：

- `map_territory.go::computeTerritories`（新）：
  1. 栅格化平面（220×220），每格归"最近建筑所属社区"（最近邻 Voronoi）→ 社区天然贴合、相邻自然分界、平铺无缝；
  2. 距任何建筑 > 2.6×中位建筑宽 = **海洋**（不归属）→ 大陆有海岸线 + 四周留白；
  3. 提每社区边界（cell 边）→ `chainEdges` 链成环 → `chaikinClosed` 圆滑（3 迭代）成海岸线。
- `buildMapGeoJSON`：buildingRects 提前 → `computeTerritories` → district emit **MultiPolygon**（平滑环）+ 标签置最大环质心。缺建筑回退矩形 bbox。
- `style.ts`：路网（highway）远视压淡变细（territory 主导、路不抢戏），中景再渐显。

**包级重布局（repackageLayout/arrangePackagesOrganic）暂关 dormant**（矩形框丑、被否）；社区仍是空间单元。

## 验证

- **Go**：`TestComputeTerritories`（每社区出环、Chaikin 平滑点数足、确定性）+ 契约测试改 MultiPolygon + 全包回归 + vet 0。
- **后端 live**：geojson district=153 全 MultiPolygon、环 257–977 点（平滑）、海洋留白；bbox 有界。
- **前端 live（症状级）**：
  - 远视：153 块**平滑有机色域**（柔和 pastel 大陆 + 海岸线 + 标签），路网淡，console error 0 / warn 0 → **像真地图、勾探索欲**（`/tmp/pkg_world.png`）。
  - 中视：色域 tessellate（曲线边界铺满，像省/国，`/tmp/pkg_mid.png`）。
  - 深视：进入色域看**函数/方法卡片 + 捆绑街道**（蓝 Function/绿 Method，五件套不变，`/tmp/deep_service.png`），room/bundle 渲染、console 0。

## 取舍 / 回滚

- 放弃"包"做空间单元（已与用户对齐：包散落只能成框）；空间分组 = 调用图社区（天然聚拢）；包身份留待用颜色/标签体现（follow-up）。
- 纯读时派生（territory 从固化建筑位置算）、不动 worker、可回滚。

## Follow-up

- 远视路网可再调（是否完全隐于 territory 之下）；territory 配色/饱和度精修；海岸线圆滑度/海洋留白调参。
- 包身份：文件按包上色 / 标签（在社区色域内再标包）。
- 规模化：territory 栅格 O(N²·建筑) 暴力，大项目需空间加速 + MVT。
- 清理 dormant 包布局代码（repackageLayout/map_pkglayout）。

## 闭环结论

远视图从"散落方框/电路图"变成**平滑有机色域真地图**（map-of-github 观感），符合"对人类友好、漂亮、勾探索欲"
北极星；中/深景（卡片+街道，用户认可部分）原样保留。这是把"方框"换成"地图"的关键一步。
