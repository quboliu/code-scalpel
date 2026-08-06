# 现状分析

## 当前实现位置

- `pkg/api/graph/map_geojson.go`：district feature 已输出 `spread`，注释明确这是“分散度 = 内聚性信号”。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`：`buildGraphInfoIndex` 已把 `spread` 写入 `GraphInfoPackage`。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/GraphInfoPanel.tsx`：`PackageDetail` 当前只在指标网格中展示“分散度”，缺少旧版“内聚好 / 中等内聚 / 功能分散”的判定。

## 旧行为

上一版独立 `PackagePanel` 使用如下规则：

- `spread < 0.18`：内聚好 · 文件抱团。
- `0.18 <= spread < 0.45`：中等内聚。
- `spread >= 0.45`：功能分散 · 内聚低。

同时展示分散度百分比，并说明“散得越开代表内聚越低”。

## 问题

统一详情框迁移时，旧版内聚性判定没有迁入，只剩 `spread.toFixed(2)`。用户因此看不到之前用来快速判断包质量的指标。

## 上下游影响

- 后端数据链路完整，不需要改接口。
- 前端只需补展示与 insight context。
- 部署后前端静态资源需要重新构建。
