# 03 方案设计

## 问题 1+2：per-file glyphScale（后端）+ icon-size 解耦（前端）
- 后端 `buildRooms` 两遍：先扫各文件，算"代表格元尺寸" `fileCell[file]` = 该文件叶子种子矩形 `min(W,H)` 的中位数
  （= 每符号在文件内典型可占的世界跨度）；取全局参考 `refCell` = 各文件 fileCell 的中位数；
  每文件 `glyphScale = clamp(fileCell/refCell, 0.55, 2.4)`，回填到该文件**所有** symbol 要素 props。
  - 同文件所有徽章同 scale → 类型/LOC 间天然一致（问题 1）。
  - 疏文件(格元大)→glyphScale 高→徽章大；密文件→小（问题 2，按文件色块空间自适应、防重叠）。
- 前端 `symbol` 层 icon-size 改为 `glyphSize()`：`interpolate(zoom)` 外层、每端点 = `['*', glyphScale, 常数]`
  （zoom 必须最外层，MapLibre 不许嵌进 *）。不再引用 loc。基准放大（0.55→2.0），徽章底图升到 S=64（放大不糊）。

## 问题 3a：点击高亮（前端）
- 新增图层：
  - `symbol-focus-ring`（circle）：选中 + 一跳邻居徽章描边光环；选中=琥珀大环、邻居=蓝小环（case-on-symbolId）。
  - `symbol-focus-icon`（symbol，allow-overlap+ignore-placement）：重绘焦点徽章在最顶，基底被压暗/碰撞剔除也始终亮。
  - `symbol-focus-label`：焦点名 at-any-zoom（选中橙、邻居深灰）。
  - `building-focus-fill` + `building-focus-outline`：按选中符号 fileId 高亮所在文件色块（琥珀填充 + 亮边）。
- 删除失效的 `room-focus-*`（kind=room 永不匹配）与 `road-call`/`road-call-focus*`（被 glyph→glyph 取代）。
- DIM 扩展：压暗 territory/building/基底 symbol icon+text/路网/bundle，让焦点网络浮起。

## 问题 3b：glyph→glyph 焦点边（前端，独立 source）
- 新增空 source `FOCUS_SOURCE`；点击时从 `GraphIndex`（outAdj/inAdj + 新增 `pos`）取邻居，按徽章坐标织
  **直线** LineString：出边 选中→邻居（箭头指被调）、入边 邻居→选中（箭头指选中），per-feature `color`
  （按 relType/方向，对齐 REL_EDGE_COLORS）。`focus-edge-line` + `focus-edge-arrow` 渲染。
- 端点取徽章中心 → 线端精确插徽章；直线 → 清晰 node-edge-node。

## 清除/互斥
`clearFocus` 重写：置空 FOCUS_SOURCE、复位 symbol-focus-*/building-focus-* filter、restore 背景。
clearAll/ESC/点空白/再点 取消 全部接上。包选择路径不动。

## 候选对比
- glyphScale 用"area/count 均值" vs "leaf min(W,H) 中位数"：后者对"一大函数+多小函数"更稳（防大徽章压小邻），选后者。
- 焦点边用 relEdge 走廊几何 vs 客户端直连：走廊端点不对齐徽章且弯绕，选客户端直连（根本解 glyph→glyph）。

## 兼容/回滚
纯读时派生 + 前端样式，无 schema/worker 改动；回滚 = revert 三文件。

## 验证方案
go build+test；tsc+next lint；live 部署；frontend-verify 截图（徽章/聚焦近景/聚焦网络/包选择）+ 指标 + console error 门禁。
