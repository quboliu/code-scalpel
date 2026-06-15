# 现状分析：图谱点击详情面板

## 参考项目观察

已用 Chromium 打开 `https://anvaka.github.io/map-of-github/#6.37/-8.302/5.847` 并点击地图点。点击后左侧出现常驻信息区，展示仓库名、简介、语言、指标、连接入口和鉴权提示，地图主体仍保留在右侧。截图保存在 `/tmp/map-of-github-after-click.png`。

## 当前前端实现

入口文件为 `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`。

- 地图数据由 `fetchMapGeoJSON(projectId)` 读取 `/projects/:id/graph/map/geojson`。
- `wireInteractions` 负责包、文件、符号三类点击。
- 点击 `district-fill` 会设置 package 高亮，并显示旧的 `PackagePanel`，只包含包分散度、岛屿数和文件数。
- 点击 `building-fill` 只弹 MapLibre `Popup`，内容为文件名和包名，没有源码和详情。
- 点击 `symbol` 会调用 `focusSymbol`，地图上高亮符号、一跳关系边和所在文件，但不会弹出统一详情面板。
- `buildGraphIndex` 已从 GeoJSON 建立 `nodeIndex`、`outAdj`、`inAdj` 和 `relGeom`，可直接用于符号详情和边说明。
- `FocusSubgraph` 组件仍在代码中，但当前左键选中符号不会设置 `focus`，实际关系阅读主要靠地图高亮。

## 当前后端实现

- `pkg/api/graph/map_geojson.go` 产出地图 GeoJSON，包含：
  - `district`：包块岛屿，带 `packageId`、`islandId`、`fileCount`、`spread`。
  - `building`：文件色块，带 `fileId`、`name`、`packageId`。
  - `symbol`：符号点，带 `symbolId`、`fileId`、`name`、`symbolKind`、`loc`。
  - `relEdge`：符号关系边，带 `source`、`target`、`relType`、`scope`。
- `pkg/api/files` 已有 `/projects/:id/files/content?path=...`，可返回完整文件内容、大小、行数、编码、截断状态等。
- `pkg/api/graph` 已有 `/projects/:id/graph/file?path=...`，可返回文件内外实体和边。
- `Service` 已持有 `llmProvider` 和 `llmModel`，`ExplainGraph` 已有直接调用 LLM 的范式。
- 现有持久化有 `GraphInsightSnapshot`、`GraphBookmark`、`GraphMapTile` 等，但没有按地图点击实体缓存解释的表。

## 关键缺口

1. 缺少统一的左侧点击详情面板。
2. 文件点击没有展示源码和文件级图谱摘要。
3. 符号点击没有把一跳边和邻居节点以文本列表呈现，更没有逐条路径说明。
4. 缺少按实体懒加载和持久化解释的 API 与模型。
5. 符号 GeoJSON 当前没有 `startLine/endLine`，面板无法准确展示源码位置。

## 上下游影响

- 新面板只挂在 MapLibre 图谱页，不影响旧 `?engine=rf` / `?engine=g6` 路径。
- 新 API 需鉴权，与现有 graph 路由一致。
- 新表由 server AutoMigrate 创建；旧数据不需要迁移。
