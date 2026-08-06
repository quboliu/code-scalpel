# Cards Layer Container Expansion 重构需求

## 背景

上一轮已把 `CardsGraphView` 的零散 workspace UI 状态集中到 `useCardsWorkspaceState`，但 layer container 展开仍把状态、自动展开、手动折叠、viewport zoom 与 reveal 联动留在 GraphView 内部。

## 范围

- 只改正式前端 Cards 模块。
- 不改变 `buildCardsLayerContainerSlice` 的布局和边投影语义。
- 不新增后端接口，不触碰正式前端 `:3000` 服务。
- 本切片只把 layer container expansion 的状态和交互规则迁出 GraphView。

## 验收

- 新增 `useCardsLayerContainerExpansion`，作为 layer container 展开/焦点/zoom auto-expand 的单一入口。
- `useCardsWorkspaceState` 不再暴露 container expansion raw state。
- `CardsGraphView` 不再持有 container expansion refs、timeout 和 reveal expand 细节。
- 补充 hook 单测覆盖手动展开/折叠、reveal 自动展开、zoom 自动展开/收回、active view 切换清理 pending focus。
