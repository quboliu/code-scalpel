# 05 交付总结

## 需求分析摘要

本任务实现 `/codesets/[id]/graph` 的前三个视觉需求：

1. package 外边界必须比内部文件分割线更粗。
2. 文件 label 保持现有颜色和文件名，但位置必须紧贴文件色块边缘。
3. 文件 label 远处可不显示；一旦显示，继续放大时不能再次消失。

第四个“文件内 symbol 从中心向四周铺开”的需求已由子 agent 在独立 worktree 处理，未混入本任务提交。

## 现状分析摘要

原实现中：

- `district-outline` 与 `building-outline` 线宽层级不稳定，中高 zoom 下文件线可能接近或超过包线。
- `ringTopAnchor` 返回的是顶部附近的内部点，label 容易看起来漂在文件色块内部。
- `building-label` 配置了 `maxzoom: zSym + 1.5`，导致 label 在高 zoom 消失。

## 设计方案摘要

采用最小兼容方案：

- 后端仍输出 `buildingLabel` Point，不改 API shape。
- `ringTopAnchor` 改为计算文件多边形顶部边界入界点，前端继续使用 `top` anchor，让 chip 从边界往文件内部展开。
- 矩形 fallback 的 label 点改为矩形上边中点。
- 前端提高 package outline 线宽、降低 building outline 线宽。
- 移除 `building-label.maxzoom`，保留 `minzoom` 和 `minLabelZoom` 首次显示条件。

## 实施内容

修改文件：

- `pkg/api/graph/map_territory.go`
- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/map_territory_test.go`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`

主要变化：

- 新增 `topBoundaryAtX`，让文件 label 锚点贴近文件多边形顶部边界。
- `buildingLabel` 的矩形 fallback 从中心点改为上边中点。
- `district-outline` 线宽改为 `2.2 -> 6.0`。
- `building-outline` 线宽改为 `0.75 -> 1.8`。
- 删除 `building-label.maxzoom`。
- 新增 `ringTopAnchor` 单元测试，覆盖矩形顶部和折线/曲线近似顶部。

## 验证结果

通过：

- `go test ./pkg/api/graph`
- `make test-frontend`
- `cd web/app && npx tsc --noEmit`
- `docker compose -f deployments/docker-compose.yml up -d --build server frontend`
- live 健康检查
- Puppeteer 真实页面验证

有一个非本任务失败：

- `go test ./...` 在 `pkg/memory` 的既有测试失败，错误为 `SQL logic error: no such table: memories (1)`。

真实页面验证核心结果：

- `building-label.maxzoom = null`
- `c.go` 在 zoom `8.8` 可见，zoom `12.5` 仍可见
- label 锚点到文件边界距离约 `3.45px`
- console errors = `0`

## 交付总结与闭环结论

前三个需求已实现、已部署到当前 `192.168.67.3:3000` live 栈，并完成真实前端验证。用户可以直接打开 `/codesets/[id]/graph` 检查视觉效果。
