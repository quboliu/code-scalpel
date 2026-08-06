# 03 方案设计

## 候选方案

### 方案 A：只监听 selectedSelection

实现简单，但无法覆盖 layer/package drill-in，已经被真实验证否定。

### 方案 B：监听当前位置快照

在 `CardsGraphView` 中把 `selectedSelection`、`activePackage`、`activeLayer` 一并传给 hook。hook 生成当前阅读位置：优先 selection，其次 active package，其次 active layer。

### 方案 C：在 onNodeClick 内手动写轨迹

可以精确捕获点击，但会把轨迹逻辑耦合进导航 hook，不利于保持 `useCardsNavigation` 单一职责。

## 最终方案

采用方案 B。

## 数据结构

`CardsTrailItem`：

- `nodeId`
- `kind`
- `label`
- `detail`
- `accent`
- `visitedAt`

最多保留 30 条。同 nodeId 去重，最新访问置顶。

## 实施切片

1. 新增 `useCardsReadingTrail({ selection, activeLayer, activePackage, locale })`。
2. 新增 `CardsReadingTrailPanel`。
3. `CardsSidebar` 增加 `trail` tab 和 props。
4. `CardsGraphView` 接入 hook，并把 `trailItems/onReveal/onClear` 传给 Sidebar。
5. 补中英文文案和样式。
6. 构建、部署、真实浏览器验证。

## 回滚

回滚本任务 commit 即可，后端数据不受影响。

## 验证方案

- `git diff --check`
- `npm run test -- ua-cards-model geojson-api`
- `NEXT_TELEMETRY_DISABLED=1 npm run build`
- Docker frontend build/up
- Puppeteer：点击 layer/package/file，打开 Trail tab，验证条目出现、点击回访、清空、map 回归。
