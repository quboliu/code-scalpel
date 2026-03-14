# 修改说明

## 改了什么

- 修正分析视图中图谱区容器在折叠切换时的 flex 约束。
- 为 G6 图谱容器新增基于 `ResizeObserver` 的尺寸监听。
- 为图谱 `setSize` 增加尺寸有效性校验和异常保护，避免动画或布局切换期间触发崩溃。

## 为什么这么改

- 原实现只监听 `window.resize`，无法感知折叠面板和拖拽分栏引起的容器尺寸变化。
- 首次折叠表格后，即使外层布局尝试扩大图谱区，画布仍可能停留在旧尺寸，表现为底部空白。
- 补齐 flex 约束后可稳定高度分配，容器级 resize 监听则保证画布与容器同步。

## 改动文件

- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx`
- `docs/change/analysis-view-table-collapse-resize-20260314/01-requirements.md`
- `docs/change/analysis-view-table-collapse-resize-20260314/02-current-state.md`
- `docs/change/analysis-view-table-collapse-resize-20260314/03-design.md`
- `docs/change/analysis-view-table-collapse-resize-20260314/04-verification.md`
- `docs/change/analysis-view-table-collapse-resize-20260314/05-change-summary.md`

## 配置变更 / 接口变更 / 数据变更

- 无配置变更。
- 无接口变更。
- 无数据结构变更。

## 是否需要回滚预案

- 需要。
- 若线上出现图谱缩放异常，可回退 `page.tsx` 中本次新增的容器级 resize 逻辑和 graph area flex 样式。

## 已知限制

- 尚未在真实浏览器中完成手工交互验证。
- 当前未引入自动化 UI 用例，后续若该页面持续演进，建议增加面板折叠和拖拽布局的前端冒烟测试。
