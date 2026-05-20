# 01 需求分析 — 修复 Draw 模块 excalidraw 引擎对话生成不渲染

## 文档信息

- Task ID: 202605200237-fix-draw-excalidraw-render
- 任务级别: A 级（多文件 Bug 修复）
- 日期: 2026-05-20

## 需求背景

用户在 `http://192.168.67.3:3000/draw` 用 excalidraw 引擎，AI 对话显示
「Completed」，但画布上什么也没有。

## 目标

- 定位 excalidraw 引擎下对话生成内容不渲染到画布的根因
- 修复，使对话生成的 excalidraw 图能正常显示在画布上

## 影响范围

- `pkg/agent/tools/drawtools/prompts.go`（excalidraw cheatsheet）
- `web/app/.../draw/lib/engines/excalidraw-serde.ts`
- `web/app/.../draw/components/canvas/ExcalidrawCanvas.tsx`

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | excalidraw 引擎对话生成后，画布显示出图形与文字 |
| AC2 | `go build` + `docker build server/frontend` 通过 |
| AC3 | 已有/保存的完整 excalidraw 图加载不回退 |
