# 02 现状分析

## 文档信息

- Task ID: 202606180056-ua-cards-export-menu
- 需求标题: Cards 视图导出菜单
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

- Header 组件：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsHeader.tsx`
- 导出逻辑：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- 文案：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
- 样式：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`

## 2. 当前调用链

1. `CardsGraphView` 内部定义 `exportGraph`。
2. `CardsGraphView` 将 `onExport={exportGraph}` 传给 `CardsHeader`。
3. `CardsHeader` 渲染一个带 `Download` 图标的按钮。
4. 用户点击按钮后直接下载 JSON。

## 3. 现有问题

- 导出按钮不是菜单，用户看不到可选格式。
- 只能导出非常粗的 overview JSON，无法导出节点/边表。
- 导出逻辑写在 `CardsGraphView` 中，后续继续扩展 PNG/SVG/分享链接会让主视图继续膨胀。
- locale 只有通用 `export`，没有导出格式与说明文案。

## 4. 上下游影响

- 上游：`CardsGraphModel` 已包含 layers、packages、files、symbols、relations 和各层 edges。
- 下游：下载只在浏览器端生成 Blob，不依赖后端。
- 验证：需要真实浏览器点击菜单并监听 download 事件。

## 5. 已知约束

- 当前生产构建有既有 lint warning，本轮不处理。
- Docker frontend 部署仍走 `deployments/docker-compose.yml`。
