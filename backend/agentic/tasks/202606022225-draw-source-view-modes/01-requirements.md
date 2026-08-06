# 01 需求分析

task: 202606022225-draw-source-view-modes
级别: A（多文件前端重构）

## 背景
`/workbench/draw` 的「Source of Truth（DSL 源码）」目前藏在右下角浮窗（FloatingSourcePanel，点顶栏 Source 按钮触发）。用户希望对齐 `/workbench/doc` 的「Live Preview / Source / Reading」分段切换条手感，把源码做成画布主区内嵌的视图切换；同时把 AIChat 从左侧移到右侧（与 doc 的「画布主区 + 右侧 AI rail」一致）。

参考截图：`~/WorkSpace/DataVolume/pics/PixPin_2026-06-03_09-53-06.png`（doc 右上角三态切换条）。

## 目标
- draw 画布主区右上角加三态切换条：`Preview` / `Source` / `Split`。
  - Preview：全幅渲染图（现默认，可缩放平移）。
  - Source：全幅 Monaco DSL 编辑器。
  - Split：左 Monaco / 右实时渲染（对应 doc 的 Live Preview，边改边看）。
- 仅 `code` 类引擎（mermaid/d2/graphviz/plantuml/markmap）显示切换条；`canvas` 类（excalidraw/drawio）保持现状无切换条。
- AIChat 移到右侧。
- Split 模式自动收起右侧 AIChat，退出 Split 恢复进入前的折叠状态。
- 三态默认 Preview，用户所选写 localStorage（`workbench.draw.viewMode`）全局记忆。
- Source/Split 编辑 DSL 实时双向同步（沿用现有 live 绑定，不加 Apply）。Split 分隔线可拖，默认 50/50。

## 非目标
- 不改引擎渲染逻辑、不改 AI 对话能力、不改保存/发布逻辑。
- canvas 引擎的 source 不做可编辑（保持只读查看）。

## 用户故事
- 我在 code 引擎下点画布右上「Source」→ 主区换成 DSL 编辑器；点「Split」→ 左编辑右渲染、右侧 AIChat 自动收起；点「Preview」→ 回到渲染图、AIChat 恢复。
- 我选的视图模式刷新/切图后保持。
- canvas 引擎（excalidraw/drawio）下没有切换条，但仍可点顶栏 Source 按钮开浮窗只读看序列化 JSON/XML。

## 影响范围
- `web/app/src/app/(dashboard)/workbench/draw/DrawShell.tsx`
- `.../draw/components/layout/ResizableShell.tsx`
- `.../draw/components/layout/CanvasArea.tsx`
- `.../draw/components/layout/TopToolbar.tsx`（Source 按钮按引擎类型条件显示）
- `.../draw/components/layout/FloatingSourcePanel.tsx`（canvas 专用、改只读）
- `.../draw/components/CodeEditorPanel.tsx`（加 readOnly）
- `.../draw/hooks/useLayoutPersistence.ts`（加 setCollapsed）
- `web/app/src/lib/i18n.tsx`（`workbench.draw.view.*` 文案）

## 约束 / 风险
- 中低。纯前端布局/状态重构，不碰后端/DB。
- 风险点：AIChat 左→右迁移牵扯 ResizableShell 折叠轨与持久化语义；Split 自动收起/恢复 AIChat 需正确记忆进入前状态，避免覆盖用户手动折叠选择。

## 验收
- code 引擎：三态切换条可见且切换正确；Split 左右可拖、AIChat 自动收起、退出恢复。
- canvas 引擎：无切换条；顶栏 Source 按钮开只读浮窗。
- viewMode 写 localStorage、刷新保持。
- AIChat 在右侧、可折叠到右边缘窄轨。
- tsc 0 error + puppeteer 真实 live 验证 0 console error。
