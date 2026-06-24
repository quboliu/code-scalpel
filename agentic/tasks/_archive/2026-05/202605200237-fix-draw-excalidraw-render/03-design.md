# 03 方案设计 — Draw excalidraw 渲染修复

## 文档信息

- Task ID: 202605200237-fix-draw-excalidraw-render
- 日期: 2026-05-20

## 候选方案

| 方案 | 描述 | 取舍 |
| --- | --- | --- |
| A 只加 restoreElements | 补齐 seed/version 等 | 形状能出，但内联 text 仍丢、箭头绑定不处理 —— 不完整 |
| B 改 cheatsheet 让 LLM 产完整元素 | LLM 自己写 seed/version/绑定 | excalidraw 元素 schema 庞大，LLM 产出不可靠 |
| C 骨架格式 + convertToExcalidrawElements（**选定**） | LLM 产简化骨架，前端用 excalidraw 官方 API 转完整元素 | LLM 只产语义、转换交官方 API，稳健 |

## 最终方案（C）

### 后端 `pkg/agent/tools/drawtools/prompts.go`

重写 `cheatExcalidraw`，描述 `convertToExcalidrawElements` 的骨架格式：
形状文字用 `label.text`、箭头用 `start.id`/`end.id` 引用、不写 seed/version 等。

### 前端 `excalidraw-serde.ts`

新增 `toExcalidrawSkeleton(rawElements)`：把 LLM 常见写法容错规整为骨架格式 ——
内联 `text` → `label.text`，`startBinding/endBinding.elementId` → `start.id`/`end.id`。
（cheatsheet 改后 LLM 应直接产骨架，此函数兜底容错。）

### 前端 `ExcalidrawCanvas.tsx`

- 动态 import 时一并取 `convertToExcalidrawElements` / `restoreElements`
- 新增 `normalizeElements(elements)`：
  - 元素已完整（含 `versionNonce`）→ `restoreElements` 兜底
  - 否则（Agent/骨架）→ `toExcalidrawSkeleton` + `convertToExcalidrawElements`，
    try/catch 失败回退 `restoreElements`
- `updateFromSource` 改用 `normalizeElements` 的结果喂 `updateScene`

## 兼容性影响

- 已完整的 excalidraw 图（保存/内置）走 `restoreElements` 分支，不受影响
- 后端 API 契约不变；仅改 LLM 提示词与前端规整逻辑

## 回滚方案

`git revert` 即可（纯前端 + 提示词，无 schema/数据变更）。

## 验证方案

1. `go build` + `docker compose build server frontend` 通过
   （TS 编译会校验 `convertToExcalidrawElements` 导出存在）
2. 重启后复现 excalidraw 对话，确认画布出图（用户浏览器症状级确认）
