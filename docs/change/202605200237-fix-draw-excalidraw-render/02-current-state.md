# 02 现状分析 — Draw excalidraw 不渲染

## 文档信息

- Task ID: 202605200237-fix-draw-excalidraw-render
- 日期: 2026-05-20

## 取证（靠证据不靠猜测）

### 后端正常

复现 `POST /api/v1/draw-agent/chat`（engine=excalidraw），抓 SSE 原文：
事件序列 `agent.thought → source.delta → source.final → done` 全部正常发出，
`source.final` 含一份 excalidraw JSON。后端链路无问题。

### 前端是症状层

`source.final` → `useDrawAgentChat` → `useEngine` 的 source effect →
`ExcalidrawCanvas.updateFromSource(source)` → `excalidrawAPI.updateScene({elements})`。

读 `ExcalidrawCanvas.tsx`：`updateFromSource` 把 `deserializeExcalidraw` 解析出的
**原始 elements 直接喂 `updateScene`**。

## 根因

1. **`updateScene` 不会 restore**。`<Excalidraw initialData>` 内部会 restore，
   但 `excalidrawAPI.updateScene` 要求传入**完整元素**。
2. LLM 产出的元素是简化格式：只有 `type/x/y/width/height/strokeColor/...`，
   **缺 `seed`/`version`/`versionNonce`/`angle`/`groupIds` 等 excalidraw 必填字段**，
   且文字以内联 `text` 字段挂在形状上（excalidraw 不支持，文字须是独立 text 元素）。
3. 缺字段的元素喂给 `updateScene` → 渲染器拿不到必需字段 → 画布空白。
4. 全前端 grep 确认：`restore` / `restoreElements` / `convertToExcalidrawElements`
   均未被使用。

补充成因：`cheatExcalidraw` 速查（`prompts.go`）只笼统说「不要省略 type/x/y/...」，
未告诉 LLM 正确的元素结构（文字用独立元素、不写 seed 等），LLM 据此产出了
直接喂 updateScene 渲染不出的简化格式。

## 已知问题

- excalidraw 0.18 提供官方 API `convertToExcalidrawElements`（骨架格式 → 完整元素，
  自动补 seed/version、处理 label 文字与箭头绑定），正是治本工具。
