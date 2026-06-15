# 02 现状分析

## 当前实现位置

当前文件内 symbol 坐标由后端生成，不是前端临时排版：

- `pkg/api/graph/map_geojson.go`
  - `buildRooms(...)` 遍历每个文件。
  - 对每个文件取 `buildingRects[file]` 内缩后的 `box`。
  - 调用 `arrangeSymbols(syms, membership, box)`。
  - 每个 symbol 点使用 seed rect 的中心点输出为 GeoJSON `Point`。
  - 容器 symbol 使用其成员 seed rect 的 bbox 顶部中点输出。
  - `roomRectsByFile[file] = sl.leaf` 继续供文件内关系路由使用。
- `pkg/api/graph/map_symbol_layout.go`
  - `arrangeSymbols(...)` 是核心布局函数。
  - 先识别容器：`Struct` / `Class` / `Interface` / `Enum`。
  - 有成员的容器不作为 leaf；成员归入 `C:<containerID>`。
  - 非容器成员按 kind 归到 `G:func` / `G:type` / `G:const` / `G:var`。
  - 第一层对 group 做 `squarifyTreemap`。
  - 第二层在每个 group rect 内对成员再做 `squarifyTreemap`。
- `pkg/api/graph/map_territory.go`
  - `computeSymbolTerritories(...)` 接收 seed rect。
  - 用 seed rect 中心点和矩形范围，在文件 province 内做栅格 Voronoi。
  - 输出 symbol 和 group 的平滑区域。

## 当前算法

当前算法是“容器聚合 + 嵌套 squarified treemap”：

1. 容器成员先被聚合进容器组。
2. 自由函数、类型、常量、变量分别进入 kind 组。
3. 按 LOC 加权，把组铺满文件矩形。
4. 组内再按 LOC 加权，把成员铺满组矩形。

这种算法的优点是空间利用率高、LOC 面积关系清晰、可确定性排序；缺点是观感会偏区块/矩阵，中心没有语义，和“从文件中心向外铺开”的用户预期不一致。

## 关键调用链

```text
GET /projects/:id/graph/map/geojson
  -> GetMapGeoJSON
  -> buildMapGeoJSON
  -> buildRooms
  -> arrangeSymbols
  -> symbol Point features
  -> computeSymbolTerritories
```

## 上下游影响

- 上游：
  - `ReadProjectSymbols` 提供 symbol 列表。
  - `ReadProjectMembership` 提供容器归属。
  - layout 结果和 territory 结果提供文件矩形与文件 province。
- 下游：
  - 前端 `building-symbol` / symbol 相关图层消费 GeoJSON 点。
  - 关系边路由使用 seed rect。
  - symbol territory 使用 seed rect 作为 Voronoi 种子。

## 已知问题

- 当前 treemap 输出过于整齐，不符合“从中心向四周铺开”的要求。
- `arrangeSymbols` 原签名没有 province 参数，只能保证落在文件矩形内，不能直接利用文件色块真实形状。
- `map_router.go` 当前注释和算法假设更接近行列网格；径向布局后需要关注关系线观感。
