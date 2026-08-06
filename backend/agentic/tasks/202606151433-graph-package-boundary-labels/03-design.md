# 03 方案设计

## 候选方案

### 方案 A：只改前端样式

仅调 `district-outline`、`building-outline` 和 `building-label` 的 anchor/maxzoom。

优点：改动最小。

缺点：现有 label 点本身在多边形内部，不是真边界点；仅改 anchor 不能保证 label 紧贴边缘。

### 方案 B：后端生成边界贴点，前端 chip 向内展开

后端把 `buildingLabel` 的 Point 从内部点改为文件最大环的顶部边界锚点。前端保持 label 样式和内容，继续使用 `icon-anchor: top` / `text-anchor: top`，让 chip 顶边贴住该边界点并向色块内部展开。包边界和文件边界在前端用不同线宽表达层级，移除 `building-label.maxzoom`。

优点：满足贴边需求，数据确定性强，不改变 feature shape。

缺点：复杂凹形文件仍只选一个边界位置；chip 实际宽度可能沿边界附近覆盖少量边线。

### 方案 C：label 沿线放置

把 label feature 改成 LineString，用 `symbol-placement: line` 沿边线绘制。

优点：天然贴合边线，未来可支持旋转。

缺点：改动 API 几何类型和前端 placement，风险高；MapLibre 的 `icon-text-fit` 与 line placement 组合约束更多。

## 最终方案

采用方案 B。

## 实施切片

1. 后端 label 锚点：
   - 新增 `ringTopEdgeAnchor`，从文件最大环的顶部中线扫描找首个内部点，并用该点反推出顶部边界交点。
   - 新增矩形 fallback 的边界锚点，使用矩形上边中点。
   - `buildingLabel` 继续输出 `Point`，字段 `kind/name/color/minLabelZoom` 保持不变。
2. 前端样式：
   - `district-outline` 线宽整体提高。
   - `building-outline` 线宽整体降低，确保同 zoom 下比包边界更细。
   - `building-label` 移除 `maxzoom`。
   - `building-label` 保持 icon/text `top` anchor，让小框贴边并向内部展开。
3. 测试：
   - 增加或调整 Go 测试，断言 `buildingLabel` 存在且坐标接近对应文件 geometry 的上边界。
   - 运行 `go test ./pkg/api/graph`。
   - 运行前端检查或聚焦测试。
   - 用真实页面验证 package/file 线宽、label 高 zoom 持续显示、label 几何贴边。

## 数据结构与接口

无新增公共 API 字段。`buildingLabel` 仍为 GeoJSON Point。

## 兼容性

- 旧前端读取 `buildingLabel` 的字段不受影响。
- 后端 cache 的 ETag 基于 body 内容，部署后 GeoJSON body 改变会自然刷新。

## 回滚

回滚本任务提交即可恢复旧的 label 点、线宽和 zoom 行为。

## 验证方案

- 静态：检查 `building-label` 不再有 `maxzoom`，`district-outline` 宽于 `building-outline`。
- Go：`go test ./pkg/api/graph`。
- 前端：`make test-frontend` 或可用的前端测试命令。
- 症状级：Puppeteer 打真实页面，检查：
  - 同一 zoom 下 `district-outline` 线宽大于 `building-outline`。
  - `buildingLabel` 在可见 zoom 和高 zoom 都能 query 到。
  - 采样 label 与对应 building 几何的屏幕距离在贴边阈值内。
