# 02 现状分析

## UA 原生实现

- `Breadcrumb.tsx` 在画布左上角渲染 absolute pill。
- overview 状态显示 `projectOverview`。
- layer-detail 状态显示：
  - 可点击的 project。
  - `›` 分隔符。
  - 当前 layer。
  - `(${escBack})` 提示。

## Cards 当前实现

- `CardsBreadcrumb.tsx` 已在 `CardsGraphCanvas.tsx` 中渲染。
- 当前内容为 `GitBranch + 项目概览 / layer / package`。
- 没有 Esc 返回提示。
- 没有 `data-testid`。
- CSS 已有 `.breadcrumb`，可在原样式上扩展。

## 影响范围

- `CardsBreadcrumb.tsx`
- `cards.module.css`
- `locales.ts`
- 任务文档。
