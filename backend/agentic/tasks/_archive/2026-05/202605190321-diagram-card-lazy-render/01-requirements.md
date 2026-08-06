# 01 需求分析 — DiagramCard grid 模式视窗懒渲染

## 文档信息

- Task ID: 202605190321-diagram-card-lazy-render
- 任务级别: S 级（单文件 ~30 行改动）
- 日期: 2026-05-19
- 委派对象: opencode + opencode/deepseek-v4-flash-free
- Review: gemini headless

## 一段式需求

前置任务 [202605190252-draw-hash-thumbnail-drawer-fixes](../202605190252-draw-hash-thumbnail-drawer-fixes/) 的 milestone B
让 `/diagram-sets` 列表 grid 卡片在无 thumbnail 时复用 GraphRenderer 实时渲染缩略图。
但当前实现是**全部 143 张 builtin 卡片同时渲染**——mermaid + graphviz 60 张占满浏览器 CPU，
d2 + plantuml 81 张并发打到 d2-renderer / plantuml-server。本任务给 DiagramCard grid 模式加
`IntersectionObserver` 视窗懒渲染：滚动到才渲染、滚出释放。

## 范围

**必须改**：`web/app/src/app/(dashboard)/draw/components/library/DiagramCard.tsx` 的 grid 模式 thumbnail 分支

**不要碰**：
- 紧凑行模式（compact）— 用在 /draw 左栏 DiagramLibrary，本来就不显示 thumbnail
- thumbnail URL 分支（有真 URL 时仍直接 `<img>`，无需懒）
- excalidraw / drawio 占位 tint 分支
- DiagramCard 其他位置（标题 / 标签 / 操作按钮）

## 验收

- 列表打开时只渲染视窗内卡片（约 6-12 张）
- 滚动时新进入视窗的卡片才触发 GraphRenderer
- 滚出视窗的卡片不卸载已渲染结果（避免来回滚反复渲染）—— 即"一次性"懒渲染
- 占位（未进入视窗时显示）保持视觉一致：用引擎彩色 tint + icon，与"不可渲染"分支共用
- 不破坏：thumbnail URL 卡片即时显示 + 占位卡片即时显示 + 抽屉打开行为不变
