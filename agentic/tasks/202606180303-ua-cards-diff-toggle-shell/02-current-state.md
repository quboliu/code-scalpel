# 02 现状分析

## UA 参考实现

参考文件：

- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/DiffToggle.tsx`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/App.tsx`
- `reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/store.ts`

UA 行为：

- store 中维护 `diffMode`、`changedNodeIds`、`affectedNodeIds`。
- `DiffToggle` 根据 `changedNodeIds.size > 0` 判断是否有 diff。
- 无 diff 时按钮 disabled。
- 有 diff 且开启时显示 changed / affected 计数。

## 当前 Cards 实现

关键文件：

- `CardsHeader.tsx`
- `CardsGraphView.tsx`
- `locales.ts`
- `cards.module.css`

当前行为：

- `CardsHeader` 中存在“差异”按钮。
- 该按钮 props 名为 `onClearSelection`，点击后调用 `clearSelection`。
- 没有 diff mode 状态。
- 没有 changed / affected 节点集合。
- 没有 no-data 文案。

## 可用数据源检查

代码搜索未发现 Cards 视图已有 `changedNodeIds` / `affectedNodeIds` 数据源。仓库中存在 layout incremental 与 snapshot diff 相关后端能力，但它们没有直接暴露为 Cards 前端可消费的 diff overlay。

## 问题

- 当前差异按钮是误导性入口。
- 点击差异会破坏当前 selection，上下文丢失。
- 后续接入真实 diff overlay 前，需要先把 Header 行为边界清干净。

## 约束

- 不伪造 diff 数据。
- 不动后端。
- 保持 Header 布局不大改。
