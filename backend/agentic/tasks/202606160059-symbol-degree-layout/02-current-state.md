# 现状分析

## 当前实现位置

- `pkg/api/graph/map_symbol_layout.go`：文件内符号布局。
- `pkg/api/graph/map_geojson.go`：将布局结果输出为 GeoJSON symbol 点，并生成符号级关系边。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`：前端 MapLibre symbol 图层样式与碰撞排序。

## 当前布局算法

当前 `arrangeSymbolsInProvince` 的核心逻辑是：

- 从符号列表中排除有成员的容器符号。
- Function/Method 优先，之后按类型、常量、变量排序。
- 排序后的第一个 leaf symbol 放在文件中心。
- 后续 leaf symbol 按黄金角和半径增长向外铺开。
- 文件 province 存在时，用边界射线和回拉逻辑保证中心点落在 province 内。
- 种子矩形面积按 LOC 估算。

## 当前容器处理

有成员的容器符号不参与 leaf 布局。GeoJSON 输出时，容器锚点被放在成员 bbox 的顶部中点。这使容器节点与普通符号节点不是同一套布局规则，也不满足“所有符号节点统一从中心往四周铺开”的要求。

## 当前关系数据

`buildRooms` 已经收到 `relEdges []csneo4j.RelEdge`，来源是 `ReadProjectRelEdges`。关系类型为 `CALLS/RETURNS/IMPLEMENTS/EMBEDS`，也是当前符号级路网和点击高亮使用的数据源。因此 degree 可以在 `buildRooms` 内直接从同一批边统计，不需要新增查询。

## 当前前端可见性

前端 symbol layer 的 `symbol-sort-key` 当前按 LOC 和容器标记排序，未使用关系连接数。这会导致即使后端把高连接节点放在中心，前端碰撞时仍可能优先保留 LOC 大或容器节点，而不是连接更多的节点。

## 已知问题

- “中心优先”的对象只覆盖 leaf symbol，不覆盖所有可见 symbol。
- 中心优先级不由连接数决定。
- 黄金角径向铺开没有显式做候选点间距优化，局部均匀性有限。
- 前端碰撞优先级与目标语义不一致。

