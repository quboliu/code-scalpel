## 当前实现位置

后端：

- `pkg/api/graph/map_symbol_layout.go`：按 degree / kind / LOC / startLine 排序，将符号从文件区域中心向外扩散。
- `pkg/api/graph/map_geojson.go`：生成 `kind=symbol` 点要素，当前输出 `degree`、`layoutRank`、`boundaryClearanceWorld`、`minSymbolZoom`。

前端：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`：当前 `symbol` 层同时绘制徽章和完整名称。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`：多处 hover/click/contextmenu/queryRenderedFeatures 仍使用 `symbol` layer id。

## 关键路径

1. 后端按文件区域生成符号 anchor。
2. 后端将符号作为 GeoJSON point feature 输出。
3. 前端 `symbolSafetyFilter()` 用 `minSymbolZoom` 控制边界安全距。
4. MapLibre `symbol` 层渲染 icon 与 text。
5. 用户点击/hover 时通过 `queryRenderedFeatures` 或 `map.on('click','symbol')` 命中符号。

## 已知问题

1. `symbol` 层开启 `icon-allow-overlap:false` 与 `text-allow-overlap:false`，本体会参与 collision。
2. MapLibre collision placement 不是 zoom 单调的；继续放大时 placement 会重算。
3. `minSymbolZoom` 只管边界安全距，不管符号之间的最近邻距离。
4. 如果直接让全部符号本体 `allow-overlap:true`，密集文件可能变成永久重叠。
5. `MapLibreView.tsx` 至少 6 处交互锚点仍写死 `symbol`。

## 影响上下游

- GeoJSON 合同增加字段，不破坏旧字段。
- 前端图层 id 改动会影响交互与弱化逻辑，需要整体迁移。
- 选中态 `symbol-focus-icon` 已经使用 `allow-overlap:true` 与 `icon-ignore-placement:true`，可作为现有模式参考。

## 现状结论

问题不是单个 label 遮蔽，也不是 sort key 调得不够好，而是节点本体被放进了 MapLibre collision 生命周期。根治必须把“节点存在性”与“名称标签可读性”拆开，并用确定性 `revealZoom` 接管密度治理。
