# 05 交付总结与闭环 — Draw excalidraw 渲染修复

## 文档信息

- Task ID: 202605200237-fix-draw-excalidraw-render
- 任务级别: A 级
- 日期: 2026-05-20

## 变更说明

### 改了什么

修复 Draw 模块 excalidraw 引擎下 AI 对话「Completed」但画布空白的问题。

| 文件 | 改动 |
| --- | --- |
| `pkg/agent/tools/drawtools/prompts.go` | 重写 `cheatExcalidraw` 速查为骨架格式（`label.text` 写文字、`start.id`/`end.id` 连箭头、不写 seed/version） |
| `web/app/.../draw/lib/engines/excalidraw-serde.ts` | 新增 `toExcalidrawSkeleton`：容错规整 LLM 元素（内联 text→label、startBinding→start） |
| `web/app/.../draw/components/canvas/ExcalidrawCanvas.tsx` | 动态 import 取 `convertToExcalidrawElements`/`restoreElements`；新增 `normalizeElements`；`updateFromSource` 改用规整后的完整元素喂 `updateScene` |

### 为什么这么改

根因：`excalidrawAPI.updateScene` 要求完整元素（不像 `initialData` 内部会
restore），而 LLM 产出的元素缺 `seed`/`version`/`versionNonce` 等必填字段、
文字内联在形状上 → 喂 `updateScene` 渲染不出 → 画布空白。

方案：LLM 产出简化「骨架」格式，前端用 excalidraw 官方 API
`convertToExcalidrawElements` 转成完整元素（自动补全字段、生成绑定文字与箭头）。

### 是否有配置/接口/数据变更

无。仅 LLM 提示词 + 前端规整逻辑，后端 API 契约不变。

### 回滚预案

`git revert` 本任务 commit 即可。

### 已知限制

- 画布实际渲染属浏览器内症状，VM 内无法驱动浏览器观测，留用户在宿主机确认
- 若 LLM 偶发产出严重偏离骨架的结构，`convertToExcalidrawElements` 抛错时
  回退 `restoreElements`（形状可出、复杂绑定可能降级）

## 闭环验收

| 验收项 | 状态 |
| --- | --- |
| 根因定位（取证：SSE 抓包 + 前端代码链路） | ✅ |
| 后端骨架格式产出 | ✅ 实测 |
| go build + docker build server/frontend | ✅ |
| 完整 excalidraw 图加载不回退 | ✅（normalizeElements 分流） |
| 画布渲染症状级 | ⏳ 待用户浏览器确认 |

## 上线建议

代码就绪、编译通过、后端骨架格式实测正确。画布渲染请用户在宿主机
`/draw` 用 excalidraw 引擎对话确认。

## 提交记录

- `fix(draw): excalidraw 对话生成经 convertToExcalidrawElements 规整后再渲染`（本 commit）
