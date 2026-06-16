## 需求分析摘要

用户要求从根上解决“符号节点在某个缩放层级出现后，继续放大反而消失”的问题。这里的核心对象是符号节点本体，不是完整名称文本。名称文本可以因空间不足被隐藏，但节点本体必须稳定存在。

## 现状分析摘要

旧实现把符号徽章和符号名称放在同一个 MapLibre `symbol` 图层里，并开启 `icon-allow-overlap:false` 与 `text-allow-overlap:false`。这会让节点本体进入 MapLibre collision placement 生命周期。由于 placement 会随 zoom、图标尺寸、文字尺寸、跨层碰撞状态重新计算，因此显示集合不是单调的。

同时，旧 `minSymbolZoom` 只约束符号到文件边界的安全距，不约束符号之间的互相间距。如果只把本体改成 `allow-overlap`，密集文件会变成大量符号同时重叠。

## 设计方案摘要

采用 Claude 审核后的最终方案：

1. 后端新增 spacing-aware `revealZoom`，用符号到更高优先级已放置符号的最近距离决定渐进显现层级。
2. 后端新增 `visibilityRank`，把显示优先级固化为数据字段。
3. 前端拆分：
   - `symbol-core`：稳定节点本体，只画徽章，不带文字，不参与 collision。
   - `symbol-label`：完整符号名称，可碰撞隐藏，不参与业务交互命中。
4. 交互全部迁移到 `symbol-core`，包括 hover、click、右键、文件/包点击护栏、空白点击判定。

## 实施内容

后端：

- `pkg/api/graph/map_symbol_layout.go`
  - `symbolLayout` 增加 `nearestSpacing` 与 `visibilityRank`。
  - 中心向外布局时记录每个符号到更高优先级符号的最近距离。
  - 新增 `symbolVisibilityRank()`。
- `pkg/api/graph/map_geojson.go`
  - 新增 `symbolNeighborSpacingPxAtZoom()`。
  - 新增 `symbolRevealZoomForNeighborSpacing()`。
  - symbol feature 输出 `nearestSymbolSpacingWorld`、`revealZoom`、`visibilityRank`。
- `pkg/api/graph/map_geojson_test.go`
  - 增加 `revealZoom`、`visibilityRank` 和间距 zoom 测试。

前端：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
  - 新增 `SYMBOL_CORE_LAYER_ID` 与 `SYMBOL_LABEL_LAYER_ID`。
  - 新增 `symbolRevealFilter()`：同时检查 `minSymbolZoom` 和 `revealZoom`。
  - 删除旧单一 `symbol` layer，改为 `symbol-core` + `symbol-label`。
  - `symbol-core` 设置 `icon-allow-overlap:true` 与 `icon-ignore-placement:true`，且没有 `text-field`。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`
  - 所有符号交互查询迁移到 `symbol-core`。
  - 背景压暗分别处理 `symbol-core` 与 `symbol-label`。
  - focus filter 使用 `symbolRevealFilter()`。
- `web/app/src/__tests__/codesets/map-style-symbol-core.test.ts`
  - 新增前端样式合同测试。

验证脚本：

- `agentic/tasks/202606160552-symbol-core-reveal-zoom/verify-symbol-core.cjs`
  - 使用真实浏览器验证图层合同、单调显示、点击信息框和 console error。

## 验证结果

已通过：

- `go test ./pkg/api/graph`
- `go test ./pkg/api/...`
- 新增 Vitest 样式合同测试 3 项通过
- server Docker build
- frontend Docker build
- 预览容器部署到 `3002/8082`
- `/health` 通过
- 图谱页面 HTTP 200
- GeoJSON 数据检查：6284 个 symbol 均有 `revealZoom` 和 `visibilityRank`
- 真实浏览器验证：
  - `ContextAssembler` / `NewContextAssembler` 从 z8.25 到 z22 `symbol-core` 均持续可查
  - `RunAnalyze` 从真实出现层级 z21.25 到 z22 `symbol-core` 持续可查
  - 点击 `ContextAssembler` 的 `symbol-core` 能打开 symbol 信息框
  - focus filter 包含一跳相关符号
  - console error 0

## 部署信息

已部署：

```text
http://192.168.67.3:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

服务：

```text
frontend: codescalpel-frontend-file-region-preview -> 3002
server:   codescalpel-server-file-region-preview   -> 8082
```

主线 `3000/8080` 未改动。

## 闭环结论

本任务已闭环。节点本体显示现在由后端确定性 `revealZoom/minSymbolZoom` 与前端 `symbol-core` 图层控制，不再由 MapLibre collision 决定生死。符号名称仍可按 collision 隐藏，但不会影响节点存在、点击、focus 或信息框。
