# 02 现状分析

## 文档信息

- Task ID: 202606180015-ua-cards-state-hooks
- 需求标题: Cards 视图交互状态层拆分
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
- 关键页面: `CardsGraphView.tsx`
- 关键组件: `CardsHeader`、`CardsGraphCanvas`、`CardsSearchBar`、`CardsPathFinderModal`、`CardsCodeViewer`
- 关键 helper: `cardsVisibleGraph.ts`、`cardsViewTypes.ts`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsGraphView.tsx` | Cards 主组装与交互状态 | 是 |
| `cardsVisibleGraph.ts` | 可见节点/边、筛选和路径装饰 helper | 否 |
| `cardsViewTypes.ts` | Cards 视图状态类型 | 可能 |
| `components/hooks/*` | 本轮新增 hooks 目录 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
CardsGraphPage
  -> CardsGraphView
  -> CardsHeader / CardsSearchBar / CardsGraphCanvas / sidebar / modals
  -> cardsVisibleGraph helpers
```

### 2.2 关键调用说明

- `CardsGraphView` 根据 active layer/package 决定 graph slice。
- 节点点击会进入 layer、进入 package、展开 file、选中 symbol。
- 筛选变化会重算可见节点和边，并清空路径查找结果。
- 搜索结果通过 `revealSelection` 定位到目标层级。
- Escape 按固定优先级关闭筛选、路径、代码查看、选中态。

## 3. 当前实现机制

### 3.1 功能行为

- 默认展示项目 overview。
- 点击 layer 进入 layer package overview。
- 点击 package 进入 package detail。
- 点击 file 展开/收起符号。
- 点击 symbol 选中并在侧栏展示信息。
- 搜索、筛选、路径查找、代码查看和 onboarding 已可用。

### 3.2 关键逻辑

- `expandedFileIdsByPackage` 控制 package detail 下 symbol 是否显示。
- `buildVisibleEdges` 在文件未展开时把 symbol 关系投影到 file。
- `selectionNodes` / `selectionEdges` 控制一跳关系高亮。
- `pathFinderResult` 控制路径命中高亮。

### 3.3 已有保护/约束

- 选中节点不可见时会清空选中态。
- slice 变化时会关闭路径弹窗并清空路径结果。
- onboarding dismissed 状态存储在 localStorage。

## 4. 已知问题

- 主组件仍有多个 `useState` / `useCallback` / `useEffect` 交织。
- 状态命名和行为边界不够清楚，不利于后续 UA 全量功能接入。
- 键盘快捷键直接依赖多个状态，新增浮层时容易破坏关闭顺序。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards 前端组件。

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- Cards 图谱模型构建结果。
- locale 文案。

### 6.2 下游影响

- 后续详情面板、路径说明、搜索体验、快捷键和浮层都将依赖这轮状态边界。

## 7. 现状结论

- 当前方案是否满足需求: 功能可用，但架构不足以承载全量 UA 对标。
- 主要缺口: 交互状态没有独立层。
- 后续设计重点: 抽 hooks、保持行为等价、验证真实页面。
