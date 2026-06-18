# 02 现状分析

## UA 参考实现

UA `LayerLegend.tsx`：

- 从 store 读取 graph layers、navigationLevel、activeLayerId。
- 显示总 layer 数或当前 active layer 名称。
- 横向列出 layer dot、layer name 和 node count。
- 在 layer detail 中把非 active layer 降低透明度。

## Cards 当前状态

- `CardsGraphModel.layers` 已经包含 layer title、color、fileCount、packageCount、symbolCount。
- `CardsGraphCanvas` 已接收 `activeLayer`、`activePackage`。
- 画布顶部左侧已有 `CardsBreadcrumb`，顶部右侧已有 graph hint。
- Header 已很拥挤，不适合继续塞完整图例。

## 差距

- 缺少一个一眼可见的 layer legend。
- 当前 active layer 只在 breadcrumb 和 header 文案中体现，不够像 UA。

## 约束

- 图例必须只读。
- 图例不能覆盖节点核心操作区域。
- 小视口下必须可横向滚动或收敛，不能撑爆布局。
