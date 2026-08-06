# 05 交付总结与闭环

task: 202606022300-draw-engine-selector-dropdown

## 变更
draw 画布工具栏的引擎选择器：7 个 pill 一整排 → 单个分组下拉。
- `EngineSelector.tsx` 重写：触发器显当前引擎彩色图标+名称+chevron；点开按「代码引擎/画布引擎」分组列出（按 adapter.kind），当前引擎打勾。轻量手写下拉（与 ExportMenu 同模式：open + 全屏遮罩 + 绝对面板）。
- `i18n.tsx`：加 `workbench.draw.engine.{label,codeGroup,canvasGroup}`（en/zh）。
- `CanvasArea.tsx`：去掉左组 `overflow-x-auto`——引擎收成下拉后不再需要横滚兜底，且该裁剪上下文会把向下展开的下拉/模板库 popover 纵向裁掉（本次排查发现并修复）。

## 闭环验收
- ✅ next build 0 error；frontend rebuild + recreate（不碰后端/DB）。
- ✅ puppeteer 真实 live：触发器显当前引擎；下拉含「代码引擎/画布引擎」两组 + 全 7 引擎；切 PlantUML 触发器更新为 PlantUML；截图确认下拉渲染正确、模板库/三态条/缩放全宽松；0 console error。

## 状态
**已闭环上线。**
