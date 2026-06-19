# 02 现状分析

## 文档信息

- Task ID: 202606190238-ua-cards-navigation-history-semantics
- 需求标题: Cards 视图导航与访问历史语义对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `CardsGraphView.tsx`
- 导航 hook: `components/hooks/useCardsNavigation.ts`
- 导航历史纯函数: `lib/cardsNavigationHistory.ts`
- 展示组件: `CardsBreadcrumb.tsx`、`CardsNavigationHistoryStrip.tsx`、`CardsHeader.tsx`、`CardsSidebar.tsx`
- 测试: `web/app/src/__tests__/codesets/ua-cards-navigation-history.test.ts`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `lib/cardsNavigationHistory.ts` | 定义 `CardsNavigationContext` 和 history 操作 | 是 |
| `components/hooks/useCardsNavigation.ts` | 维护 active layer/package、selected node 和 history | 是 |
| `ua-cards-navigation-history.test.ts` | 现有导航历史单测 | 是 |
| `CardsGraphView.tsx` | 调用导航 hook，传递 handlers | 尽量不改或极小改动 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户点击 / 搜索 / 文件面板 reveal / trail reveal
  -> CardsGraphView 包装 revealSelectionWithDetail / revealNodeWithDetail
  -> useCardsNavigation.revealSelection / revealNode / onNodeClick
  -> navigateToContext
  -> pushCardsNavigationContext
  -> 更新 activeLayerId / activePackageId / selectedNodeId / navigationHistory
```

### 2.2 关键调用说明

- `navigateToContext` 默认 `recordHistory=true`，几乎所有导航都会 push 当前 context。
- `goBack` 当前根据 `activePackageId` / `activeLayerId` 做层级后退，但也通过 `navigateToContext` 记录历史。
- `goHistoryBack` 从 `navigationHistory` 弹出完整 context，会同时改层级和选中节点。
- `revealSelection` 会根据 selection kind 推导 layer/package 并跳转。

## 3. 当前实现机制

### 3.1 功能行为

- overview 点 layer 会进入 layer view。
- layer view 点 package 会进入 package detail。
- package detail 点 file 会展开文件并选择文件。
- 搜索 reveal file/symbol 会进入对应 package detail 并选中节点。
- history strip 展示最近 context，允许返回。

### 3.2 关键逻辑

- `CardsNavigationContext = { activeLayerId, activePackageId, selectedNodeId }`。
- history 的条目是完整 context，不区分“层级位置”和“节点访问”。
- `describeCardsNavigationContext` 根据 context 里是否有 `selectedNodeId` 来描述节点，否则描述 active package/layer/overview。

### 3.3 已有保护/约束

- `pushCardsNavigationContext` 会跳过完全相同的 context。
- history 有 50 条上限。
- 文件展开状态按 package 独立保存。

## 4. 已知问题

- 纯层级跳转会进入访问历史，导致 history strip 混入 overview/layer/package。
- 节点访问历史和层级后退共享同一种 context，语义不清。
- UA 原生实现有 `navigationLevel` / `activeLayerId` 和 `nodeHistory` 两套状态，本地实现尚未分离。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards structural view。
- Cards search/reveal。
- Cards sidebar history strip。

### 5.2 相关接口

- 无后端接口。

### 5.3 相关配置

- 无配置。

### 5.4 相关表结构 / 存储结构

- 无数据库结构。

## 6. 上下游影响

### 6.1 上游依赖

- `CardsGraphModel.nodeToSelection` 必须能从节点 id 找到 selection。
- `model.layerByPackage` 必须能从 package 推回 layer。

### 6.2 下游影响

- `CardsSidebar` 仍需要 `navigationHistory` 和 `navigationContext` 来显示 history strip。
- `CardsHeader` 的 `onBack` / `onHistoryBack` 仍需要保持现有入口。
- 未来 DomainGraph / KnowledgeGraph 可复用更清晰的导航语义。
