# 01 需求分析 — diagram-sets 封面预览改为完整缩略

## 背景

`/diagram-sets` 列表页里每张图的封面预览目前只显示整张图的**一部分**（被裁切），
用户看不到图的全貌。

## 目标

封面预览改为**完整缩略整张图**——刚刚好把整张图 fit 进封面框里呈现，不裁切。

## 非目标

- 不改后端缩略图生成逻辑（SVG 渲染本身没问题）
- 不改封面框的宽高比/卡片整体布局（保持现有 16:9 卡面）
- 不处理 excalidraw / drawio 的占位符路径（它们本就没有缩略图，走彩色占位）

## 输入输出

- 输入：现有 diagram 缩略图（后端预渲染 SVG，或前端 GraphRenderer 实时渲染）
- 输出：封面框内完整、居中、按比例缩放（contain）的整图缩略；空白处留白可接受

## 影响范围

- 仅前端组件 `web/app/src/app/(dashboard)/workbench/draw/components/library/DiagramCard.tsx`
- 该组件被 `/diagram-sets` 列表页与 workbench/draw 图库共用——改动两处页面都会受益，需确认 workbench 图库视觉也可接受

## 约束

- 单文件 CSS/结构微调，不得扩大范围
- 不得在 worktree 内跑 docker compose up/recreate（会 wipe 主 DB 卷）

## 验收

- `/diagram-sets` 各引擎（mermaid/graphviz/d2/plantuml）封面均显示**完整整图**，无裁切
- 竖长图、宽扁图都能完整 fit，居中，超出部分不被切掉
- workbench/draw 图库卡片视觉不退化
