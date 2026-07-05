# 04 验证 — map-redesign

- 后端切片：`go test ./pkg/api/graph/...` 过；server 容器重建部署（health 200）。
- 前端：tsc 自有错误 0；vitest 106/528 全过（map-style 既有测试不破）。
- live 验证（:3000/graph?view=map，console error 0，截图留档 f-map-*.png）：
  - 色块边缘由像素阶梯锯齿变平滑圆弧（Chaikin 生效）；
  - 包名标签由全图 2 个升至 11+（阈值放宽一档生效）；
  - 左上搜索框可用：输入 tsdb → 首个命中「包 tsdb/chunkenc」→ 飞行定位截图；
  - hover tooltip 出现（f-map-tooltip.png）；
  - 联动：地图右键菜单含「在探索器中打开」；探索器右键含「在地图上查看」（?view=map&focus= 飞行）。
