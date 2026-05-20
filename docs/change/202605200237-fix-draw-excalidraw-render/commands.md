# 命令与工具记录

## 文档信息

- Task ID: 202605200237-fix-draw-excalidraw-render
- 日期: 2026-05-20

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `docker logs codescalpel-server \| grep draw` | 找 draw 相关日志 | 无直接错误 |
| 2 | 读 `drawchat/handler.go`、`service.go` | 摸 drawchat SSE 流程 | ✅ |
| 3 | `curl -N POST /draw-agent/chat`（excalidraw） | 复现，抓 SSE 原文 | ✅ source.final 正常发出 |
| 4 | 读 `ExcalidrawCanvas.tsx`、`excalidraw-serde.ts`、`useEngine.ts` | 定位前端渲染链路 | ✅ updateScene 喂原始元素 |
| 5 | `grep restore/convertToExcalidrawElements` 前端 | 确认未用补全 API | ✅ 均未使用 |
| 6 | Edit `prompts.go` `cheatExcalidraw` | 改写为骨架格式速查 | ✅ |
| 7 | Edit `excalidraw-serde.ts` | 新增 `toExcalidrawSkeleton` | ✅ |
| 8 | Edit `ExcalidrawCanvas.tsx` | `normalizeElements` + convert/restore 引用 | ✅ |
| 9 | `go build` + `docker compose build server frontend` | 构建验证 | ✅ |
| 10 | 重启 + `curl -N POST /draw-agent/chat` 复测 | 验新 cheatsheet 产骨架格式 | ✅ label.text + id |

## 失败 / 学到的

1. **`excalidrawAPI.updateScene` 与 `initialData` 行为不同**
   - `<Excalidraw initialData>` 内部会 restore；`updateScene` 不会，要求完整元素
   - 把外部/LLM 来源的部分元素喂 `updateScene` 必须先 restore 或
     `convertToExcalidrawElements`
2. **让 LLM 产「骨架」而非「完整元素」**
   - excalidraw 完整元素含 seed/versionNonce 等随机/管理字段，LLM 产不可靠
   - 正解：LLM 只产语义骨架，交 excalidraw 官方 `convertToExcalidrawElements` 转换
