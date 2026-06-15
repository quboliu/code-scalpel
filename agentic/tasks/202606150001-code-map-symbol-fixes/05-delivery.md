# 05 交付总结与闭环

## 任务目标
修代码地图符号可视化四问：① 徽章大小一致（不随类型/LOC）② 徽章放大且按文件自适应充分利用空间
③a 点击符号有徽章+文件高亮 ③b 聚焦态 glyph→glyph 清晰网络（端点落徽章、带箭头）。

## 变更说明（文件 + 函数 + 关键改动）
1. `pkg/api/graph/map_geojson.go::buildRooms`
   - 符号要素改为延后发射；新增每文件 `fileCell`（叶子种子 min(W,H) 中位数）与全局 `refCell`（中位数）；
     回填 per-file `glyphScale = clamp(fileCell/refCell, 0.55, 2.4)` 到所有 symbol 要素 props。
2. `_map/lib/style.ts`
   - 新增 `FOCUS_SOURCE` 常量、`glyphSize()` 助手；`symbol` 层 icon-size 改 `glyphScale × zoom 曲线`（去掉 loc）、放大、text-offset 调大。
   - 新增图层：`building-focus-fill`、`focus-edge-line`、`focus-edge-arrow`、`building-focus-outline`、
     `symbol-focus-ring`、`symbol-focus-icon`、`symbol-focus-label`。
   - 删除失效层：`road-call`、`road-call-focus(-arrow)`、`room-focus-fill/outline/source/label`，及孤儿 `roomColor/roomBorderColor`。
3. `_map/MapLibreView.tsx`
   - 加 `FOCUS_SOURCE` 空源；`registerKindIcons` 底图 S=48→64（放大不糊）。
   - `GraphIndex` 增 `pos`（符号→徽章经纬度）与 nodeIndex.file；`buildGraphIndex` 填充。
   - 重写 `clearFocus` / `focusSymbol`：客户端按徽章坐标织 glyph→glyph 直线注入 FOCUS_SOURCE + 高亮选中徽章/邻居/文件 + 背景压暗；新增 `focusEdgeColor`。
   - DIM 扩展（压基底 symbol icon、territory、building、路网、bundle）。

## 闭环验收
- go build / go test(pkg/api/graph) / tsc / next lint：全绿。
- live 部署（server healthy、frontend up）。
- 后端对账：6284 symbol 全带 glyphScale、同文件一致（非一致文件 0）、分布 0.55/1.13/2.4。
- 症状级四张截图（shots/）多模态读图确认达标；回归（ESC 清除、包选择面板）正常；console error 全程 0。

## 已完成项 / 未完成项
- 已完成：四问全部修复 + 回归保持 + 全绿验证。
- 未完成：常显关系线整体密度优化（非本次范围，老问题）。

## 备注
未 git commit（按主持者要求，留待 review）。
