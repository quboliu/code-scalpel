# 现状分析：Cards 视图重做前状态

## 分支状态

当前分支为 `feat/graph-cards-view`，上一提交 `a47d78aa` 已移除旧 Cards 实现并推送。旧实现未进入 `origin/main`。

## 默认地图现状

默认 `/codesets/[id]/graph` 使用 MapLibre 真实地图，数据来自：

- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi.ts`
- `/projects/:id/graph/map/geojson`

该 GeoJSON 内已有：

- `kind=district`：package 岛，包含 `packageId`、`islandId`、`islandCount`、`fileCount`、`spread`、`color`。
- `kind=building`：file 色块，包含 `fileId`、`packageId`、`name`、`color` 等。
- `kind=symbol`：符号点，包含 `symbolId`、`fileId`、`name`、`symbolKind`、`loc`、`startLine`、`endLine`、`degree` 等。
- `kind=relEdge`：符号级关系边，包含 `source`、`target`、`relType`、`scope`、`segmentIds`。

## 可复用能力

- `GraphInfoPanel` 已能展示 package/file/symbol 信息，并包含文件内容和 `mapInsight` 懒加载说明逻辑。
- `@xyflow/react` 已在前端依赖中。
- `elkjs` 和 `d3-force` 已在前端依赖中。
- UA 源码确认使用 React Flow、ELK、d3-force、深色主题、顶部工具栏、右侧信息栏、MiniMap、Controls、Code Viewer 和 Path Finder。

## 当前缺口

- `view=cards` 入口已被删除，需要重新接入。
- 需要新增 GeoJSON → UA Cards model 的适配层。
- 需要新增 UA 风格 React Flow renderer、节点卡片、边高亮和 i18n 文案。
- 需要避免一次性渲染过多 symbol 节点导致首屏不可用。
- 当前 Cards header 已有 `Path` 按钮，但按钮行为仍是 `fitView`，不是 UA 的路径查找弹层。
- 当前 Cards 已经有“当前可见边”聚合/投影逻辑，Path Finder 应直接基于这批可见边计算和高亮，避免引入第二套关系线。
- 当前 Cards header 已有节点类型快速筛选按钮，但只有 `package/file/symbol` 三个 boolean；`Filter` 按钮只是把筛选重置成默认值，尚未实现 UA `FilterPanel.tsx` 的 dropdown panel。
- 当前 Cards GeoJSON 没有 UA 原生的 `complexity` 字段；如需对齐 Filter Panel 的 complexity section，需要由 Cards 适配层按现有度量派生。
