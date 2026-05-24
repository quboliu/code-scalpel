# 01 - 需求分析

- Task ID: 202605240059-draw-agent-codegen-discipline
- 日期：2026-05-24
- 任务级别：A 级（后端 + 前端 + 提示词三层改动，跨多文件）

## 需求背景

用户在 `/workbench/draw` 用 mermaid 引擎，输入「生成 mysql 的架构」，Agent 返回了 SQL DDL（`CREATE TABLE users (int id ...)`），mermaid 解析失败：
```
Parse error on line 3: ... TABLE users ( int id ----^ Expecting 'BLOCK_STOP'...
```

用户点「重新生成」也无效（按钮 dead，无 onClick），整个生成链路缺失语法纪律与失败修复能力。

## 目标

深度优化 Draw 模块 Agent 生成代码的纪律，确保：
1. **不再生成"看似合理但引擎无法解析"的 source**——典型是 mermaid 引擎下出现 SQL DDL
2. **生成代码到达渲染器之前必须经过校验**，引擎 mismatch 直接 reject 而非透传
3. **失败时有可用的恢复路径**——重新生成按钮可用且带上下文，用户能一键修复

## 非目标

- 不改 LLM provider（仍是 DeepSeek）
- 不引入新依赖
- 不动 SSE 协议格式（只在 error event 里加结构化字段，向后兼容）
- 不实施用户 `@engine` 标注（留 PR2）
- 不接入完整 ReAct 工具链（架构升级，超本任务范围）

## 输入

- 现有 7 引擎（mermaid/plantuml/graphviz/d2/markmap/excalidraw/drawio）
- 后端 `pkg/api/drawchat/` + `pkg/agent/tools/drawtools/`
- 前端 `useDrawAgentChat.ts` + `AIChat.tsx`
- 用户截图 `~/WorkSpace/DataVolume/pics/PixPin_2026-05-24_12-57-54.png` 的触发场景

## 输出

- 后端：增强 `PromptCommon` + `cheatMermaid`（加 erDiagram/flowchart/classDiagram 示例 + 禁 SQL）；新增 `ValidateSource()` 校验函数；严化 `splitSourceAndProse` 的 fence 匹配；Service.Run() 拿到 source 后强制校验，失败发结构化 error event
- 前端：`useDrawAgentChat` 解析结构化 error event；`AIChat` 重新生成按钮 onClick 实装（携带上次错误上下文重发）
- 单测：每引擎 validate happy path + reject case；cheatMermaid 内容回归测试
- 端到端：curl 模拟"生成 mysql 架构"，断言不再返 SQL DDL

## 影响范围

- 后端：3-4 个 Go 文件（prompts.go 重写 + 新增 validate.go + service.go 加校验调用 + 可能 dto.go 错误协议字段）
- 前端：2 个 TS 文件（useDrawAgentChat.ts SSE 处理 + AIChat.tsx 按钮 onClick）
- 测试：1-2 个 _test.go 文件
- 文档：本任务 5 件套
- 数据：无
- 配置：无

## 约束条件

- 后端单测必须全通过
- 前端 tsc + vitest 必须全通过
- docker rebuild + 路由 curl 200
- 不破坏现有 SSE 协议（chat.delta / source.delta / source.final / done 事件不变）
- error event schema 向后兼容（新字段 optional）

## 风险点

| 风险 | 缓解 |
|---|---|
| 校验过严误拒合法 source | mermaid 校验仅检查首行图类型关键字 + SQL 禁词；不做完整 parser 校验 |
| LLM 修复后仍出错 → 用户多次点重发 | 不做自动重试（避免 token 浪费 + 循环）；保留人工触发 |
| 后端校验改动影响其他场景 | 单测覆盖；先在 mermaid 引擎严卡，其他引擎放宽 |
| Mermaid SDK 升级图类型变化 | 校验关键字列表写在常量里，未来加新图类型时同步 |

## 验收标准

| AC | 项 | 评定方式 |
|---|---|---|
| AC1 | curl `POST /draw-agent/chat engine=mermaid message="生成 mysql 的架构"` 不再返回 `CREATE TABLE` | curl + grep |
| AC2 | 后端校验函数单测全过：mermaid 拒 SQL DDL、接受 erDiagram；其他 6 引擎基本规则 | go test |
| AC3 | 校验失败时返回结构化 error event（含 `code`、`reason`、`hint`） | curl 看 SSE 帧 |
| AC4 | 前端「重新生成」按钮 onClick 实装：点击后用上次错误信息组装新消息重发 | 浏览器实测 |
| AC5 | `cheatMermaid` 含 erDiagram 完整示例 + 禁词警告 | grep + 单测 |
| AC6 | Go test 通过 | `go test ./pkg/api/drawchat/... ./pkg/agent/tools/drawtools/...` |
| AC7 | 前端 tsc + vitest 通过 | CLI |
| AC8 | docker build + 路由 200 | CLI |
| AC9 | 用户浏览器实测同一 prompt 不再出现 mermaid parse error | 实测 |
