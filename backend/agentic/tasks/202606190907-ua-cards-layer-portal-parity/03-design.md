# 03 方案设计

## 文档信息

- Task ID: 202606190907-ua-cards-layer-portal-parity
- 需求标题: Cards 视图补齐 UA layer portal 跨层入口语义
- 日期: 2026-06-19
- 负责人: Codex

## 候选方案

### 方案 A: 完整移植 UA container + portal + lazy layout

优点:

- 最接近 UA 原生 structural graph。
- 后续 container 展开能力可以一步到位。

缺点:

- 会重写当前 structural model、layout 和交互，风险大。
- 当前用户仍在持续验收 Cards 多能力，直接重写会扩大回归面。

### 方案 B: 本轮只补 layer portal，保留当前 package 结构

优点:

- 直接补齐一个明确 UA 原生语义缺口。
- 基于现有 `relations/layerByPackage/packageOverviewByLayer` 派生，数据源统一。
- 变更范围可控，便于测试和部署。

缺点:

- 仍未完成 UA container 聚合/展开的完整对标。

## 最终方案

采用方案 B。

本轮新增 `portal` 作为 Cards structural node kind，但限定为导航入口，不进入 `nodeToSelection`。构建每个 layer overview 时：

1. 保留当前 layer 内 package nodes。
2. 保留当前 layer 内 package-package 聚合边。
3. 额外扫描所有跨 layer relations。
4. 对每个目标 layer 生成一个 portal node。
5. 对当前 layer 内相关 package 到目标 layer portal 生成虚线 portal edge，并以连接数作为 label。
6. 点击 portal 时直接进入目标 layer overview。

## 数据结构变更

- `CardsNodeKind` 扩展为 `package | file | symbol | portal`。
- `CardsNodeData` 增加可选字段：
  - `targetLayerId?: string`
  - `targetLayerName?: string`
  - `connectionCount?: number`

## 关键实现点

- `cardsModel.ts`
  - 新增 `portalLayerNode(targetLayer, count)`。
  - 新增 `buildLayerPortalEdges(...)`，按当前 layer package 与外部 target layer 聚合。
  - `packageOverviewByLayer.set(layer.id, ...)` 改为 package nodes + portal nodes + package edges + portal edges 一起布局。

- `CardsNodes.tsx`
  - 新增 `PortalCard`。
  - `cardsNodeTypes` 注册 `portal-card`。

- `useCardsNavigation.ts`
  - `onNodeClick` 若 `node.data.kind === 'portal'` 且有 `targetLayerId`，执行 `navigateToContext({ activeLayerId: targetLayerId, activePackageId: null, selectedNodeId: null })`。
  - portal click 不进入 node history，因为它是 layer drill affordance，不是普通节点访问。

- 测试
  - `ua-cards-model.test.ts`: 构造跨 layer package relation，断言 portal node 和 portal edge 出现在 source layer overview。
  - `ua-cards-navigation-history.test.ts`: hook 中点击 portal node 后进入目标 layer，不记录 node history。

## 兼容性

- 现有 package/file/symbol selection 不变。
- portal 没有 `nodeToSelection`，不会进入搜索结果和详情面板。
- `localSelectedNodes` 和 edge decoration 可继续基于边邻接工作。

## 回滚方案

- revert 本任务 commit。

## 验证方案

1. 跑 targeted Vitest：
   - `ua-cards-model.test.ts`
   - `ua-cards-navigation-history.test.ts`
2. 跑相邻 Cards smoke/search 测试。
3. `npm run build`。
4. 部署到 3000。
5. 使用真实浏览器冒烟验证 Cards 页面可打开，无 console error。
