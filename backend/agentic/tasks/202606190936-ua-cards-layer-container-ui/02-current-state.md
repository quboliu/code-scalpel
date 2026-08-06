# 02 现状分析

## 文档信息

- Task ID: 202606190936-ua-cards-layer-container-ui
- 需求标题: Cards 视图 layer container 可视化
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: Cards graph 页面中的 `CardsGraphView`
- 关键服务: 前端 `buildUaCardsModel`
- 关键页面: `/codesets/[id]/graph?view=cards`
- 配置位置: 无

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `cardsModel.ts` | Cards 节点/边类型与模型构建 | 需要扩展 container kind/data |
| `cardsContainers.ts` | container 派生和边聚合基础模型 | 复用，不直接扩大职责 |
| `CardsGraphView.tsx` | 选择当前 graph slice 并执行过滤/搜索/选中态 | 需要接入 layer container slice |
| `CardsNodes.tsx` | React Flow node type 渲染 | 需要新增 container node |
| `cardsVisibleGraph.ts` | 过滤、搜索、可见边和复杂度 | 需要兼容 container kind |
| `cardsViewTypes.ts` / `cardsDetailLevel.ts` | 筛选状态与细节级别 | 需要加入 container kind |
| `locales.ts` | 中英文文案 | 需要加入 container 文案 |
| `cards.module.css` | Cards 节点视觉样式 | 需要新增 container 样式 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户打开 Cards 视图
  -> buildUaCardsModel 从 GeoJSON 生成 overview/layer/package detail slices
  -> CardsGraphView 根据 activeLayerId/activePackageId 选择 graphSlice
  -> baseNodes 执行本地化、过滤、detail 可见性
  -> buildVisibleEdges 依据可见节点生成画布边
  -> CardsGraphCanvas 渲染 React Flow
```

### 2.2 关键调用说明

- `activeLayerId && !activePackageId` 时使用 `model.packageOverviewByLayer.get(activeLayerId)`。
- 该 slice 当前包含 package nodes、portal nodes、package-package aggregated edges、package-portal edges。
- 搜索、筛选、focus、path finder 都基于 `CardsGraphView` 中的 `viewNodes/viewEdges`。

## 3. 当前实现机制

### 3.1 功能行为

- project overview: 展示 layer cards。
- layer overview: 展示 layer 内 package cards 和 cross-layer portal cards。
- package detail: 展示 file/symbol cards。
- 点击 portal 会切换到目标 layer。

### 3.2 关键逻辑

- package/portal 节点在模型构建期已经布局好。
- 当前没有 layer container 节点。
- 现有 `cardsContainers.ts` 可根据路径或关系 fallback 产出 containers/ungrouped，并可聚合 container 之间的边。

### 3.3 已有保护/约束

- `buildVisibleEdges` 会过滤不可见端点。
- `onlyRenderVisibleElements` 降低大图渲染压力。
- React Flow 节点不可拖拽，布局由模型负责。

## 4. 已知问题

- layer overview 仍是平铺 package，缺少 UA 分组视觉。
- 如果在 UI 层单纯隐藏 package child，原边端点会变成不可见节点，导致边被过滤或显示异常。
- `CardsNodeKind` 没有 `container`，过滤和 detail level 无法识别 container。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards structural mode。
- Cards container 基础模型。
- Cards node rendering。

### 5.2 相关接口

- 无后端接口。

### 5.3 相关配置

- 无配置。

### 5.4 相关表结构 / 存储结构

- 无数据库变更。

## 6. 上下游影响

### 6.1 上游依赖

- `packageOverviewByLayer` 必须继续提供 package/portal slice。
- `deriveCardsContainers` 的策略输出必须稳定。

### 6.2 下游影响

- 搜索、筛选、selection、高亮、path finder 会消费 container 化后的可见 nodes/edges。
- package detail 和 non-structural graph modes 不应受影响。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，已有数据基础但没有 UI 接入。
- 主要缺口: layer container topology、container node 渲染、可见边投影。
- 后续设计重点: 先把 topology 纯函数化，确保边永远只连当前可见节点，再接入 React。
