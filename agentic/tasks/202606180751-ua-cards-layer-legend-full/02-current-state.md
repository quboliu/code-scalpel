# 02 现状分析

## UA 原生实现

- `LayerLegend.tsx` 遍历 `layers.map(...)`，显示所有 layer。
- `navigationLevel === "layer-detail"` 时：
  - 当前 layer 为 active。
  - 非当前 layer dot opacity 为 `0.3`，label opacity 为 `0.4`。

## Cards 当前实现

- `CardsLayerLegend.tsx` 使用 `pickVisibleLayers(layers, activeLayer)`。
- overview 只显示前三个 layer。
- active layer 时显示当前 layer + 两个其他 layer。
- 剩余 layer 显示为 `+N层`。
- CSS 已有横向滚动容器，可以支撑全量展示。

## 影响范围

- `CardsLayerLegend.tsx`
- 任务文档。
