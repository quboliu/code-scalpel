# 03 方案设计

## 最终方案

- 移除 `pickVisibleLayers` 和 `hiddenLayerCount`。
- `CardsLayerLegend` 直接渲染 `layers.map(...)`。
- 保留现有 active/dimmed class 规则。
- 保留 `.layerLegendItems` 横向滚动。

## 验证方案

- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend 重建部署到 `3000`
- 真实浏览器：
  - overview 下 `ua-cards-layer-legend-item` 数量为 `8`。
  - 进入 layer 后数量仍为 `8`。
  - active legend item 数量为 `1`。
  - Console errors 为 `0`。
