# 现状分析

## 文档信息

- Task ID: 202605220013-drawio-agent-render-evidence
- 日期: 2026-05-22

## 当前功能实现位置

- AI 对话流 Hook：`web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts`
- AI 对话 UI：`web/app/src/app/(dashboard)/draw/components/AIChat.tsx`
- drawio 画布组件：`web/app/src/app/(dashboard)/draw/components/canvas/DrawIoCanvas.tsx`
- drawio 引擎定义：`web/app/src/app/(dashboard)/draw/lib/engines/drawio.ts`
- 后端 draw chat SSE：`pkg/api/drawchat/service.go`

## 关键代码路径

1. 用户在 AIChat 输入提示词并发送。
2. `useDrawAgentChat.sendMessage()` 调用 `/draw-agent/chat`。
3. Hook 解析 SSE 事件并将 `source.delta` / `source.final` 传给 `onSourceDelta`。
4. AIChat 当前只在 `final === true` 时调用 `onSourceChange()`。
5. 页面 source 状态变化后传入 drawio 画布。
6. `DrawIoCanvas` 通过 `iframe.contentWindow.postMessage({ action: 'load', xml })` 加载 XML。

## 已知问题与待验证假设

- 用户侧症状：UI 显示完成并收到 `+1253 字符`，但 drawio 未绘图。
- 已验证事实 A：浏览器 `/draw-agent/chat` SSE 返回了 `agent.thought`、`source.delta`、`source.final`、`done`，不是 `source.final` 丢失。
- 已验证事实 B：UI 事件显示 `+1253 字符`，Source 面板 Monaco model 长度为 1253 且内容是默认“开始/处理/结束”流程图。
- 已验证事实 C：drawio iframe message 只记录到初始默认图的 `load`，截图也显示画布仍是默认流程图。
- 已验证事实 D：直接用空白/极简 source 调用同一后端和同一提示词时，SSE 返回了 PostgreSQL 结构图相关 XML，说明后端有能力生成目标图。

结论：当前断点不是 SSE 协议丢包，而是新建图场景下前端把默认占位 source 作为“当前编辑器源码”提交，后端提示词包含该默认源码，模型返回了默认流程图的修改/复述结果。

## 数据流与调用链

```text
AIChat 输入
  -> useDrawAgentChat.sendMessage()
  -> POST /api/v1/draw-agent/chat
  -> SSE: status / thought / source.delta / source.final / done
  -> AIChat onSourceDelta()
  -> DrawPage onSourceChange()
  -> engine.deserialize()
  -> DrawIoCanvas source prop
  -> diagrams.net iframe postMessage(load)
```

## 相关模块、接口、配置

- 前端 API base 使用 `web/app/src/lib/api-base.ts` 解析。
- 登录页默认账号为本地管理员账号，浏览器自动化可直接提交登录表单。
- 当前审阅服务：`http://127.0.0.1:3005/draw` 返回 200。

## 可能受影响上下游

- 仅 drawio 引擎的 AI 生成应用路径。
- Mermaid、PlantUML、Graphviz、D2、Excalidraw 的 source 应用路径可能共享部分 Hook，需要避免改变其它引擎语义。
