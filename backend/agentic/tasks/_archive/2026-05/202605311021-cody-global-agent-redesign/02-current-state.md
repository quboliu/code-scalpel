# 02 现状分析 —— 现有 advisor 全局助手

## 组件与挂载

| 件 | 文件 | 角色 |
| --- | --- | --- |
| 触发图标 | `components/advisor/advisor-icon.tsx` | navbar 内嵌 Sparkles 按钮，`toggleWidget`；状态映射 idle/thinking/has-response 动画类 |
| 悬浮 widget | `components/advisor/advisor-widget.tsx` | `fixed top-14 left-4` 不可拖不透明面板，header（标题 + 全屏 + ✕）+ 消息区 + ChatInput；`mode==='fullscreen' \|\| !widgetOpen` 时不渲染 |
| 全屏页 | `app/(dashboard)/assistant/page.tsx` | 路由 `/assistant`；`setMode('fullscreen')`；左侧历史侧栏 + 欢迎屏（4 建议）+ 会话视图 |
| 输入 | `components/advisor/chat-input.tsx` | `<textarea>` 自适应高；`onSend/onCancel/isStreaming/placeholder/autoFocus`；Enter 发送 Shift+Enter 换行 |
| 消息 | `components/advisor/chat-message.tsx` | user 纯文本 / assistant 走 `MarkdownView compact`；头像 Bot/User |
| 流式 | `components/advisor/streaming-message.tsx` | 渲染 `stream` 流式态 |

挂载链：`app/(dashboard)/layout.tsx` → `ImmersiveProvider > ImmersiveLayout`，children 旁渲染 `<AdvisorWidget/>`；`top-navbar.tsx:81` 渲染 `<AdvisorIcon/>`。layout 的 effect：非 `/assistant` 路由 `setAdvisorMode('widget')`。

## 状态（`stores/useAdvisorStore.ts`，zustand + persist）

- `conversationId / conversations / messages / currentSessionId`
- `stream: { textDelta, toolUses(Map), toolResults(Map), thinkingDelta, status: idle|connecting|streaming|done|failed, result, error }`
- UI：`mode: 'fullscreen'|'widget'|'hidden'`、`widgetOpen: boolean`
- actions：`sendMessage`（POST `/advisor/chat` → for-await `api.advisor.stream` 逐事件累积 → session_done 落 assistant 消息）、`loadConversations/loadConversation`（404 清失效 convId）、`setMode/toggleWidget/setWidgetOpen`、`deleteConversation`、`newConversation`、`cancelSession`
- **persist**：`name='advisor-storage'`，`partialize` 只存 `{ conversationId, mode }`

## 后端接口（复用、不改）—— `lib/api.ts` `api.advisor.*`（2900-2950）

- `chat({message, conversation_id?})` → `{ session_id, conversation_id, status }`
- `stream(sessionId)`：async generator，`fetch /advisor/stream/{id}`，逐行解析 SSE，yield `{event,data}`：`text_delta / thinking_delta / tool_use / tool_result / session_done / error`
- `listConversations()` / `getConversation(id)` / `deleteConversation(id)` / `cancel(convId, sessionId)`
- 类型 `AdvisorConversation`、`AdvisorMessage`
- 后端实现：`pkg/api/advisor/handler.go`、`pkg/agent/advisor*.go`、`internal/models/advisor.go`（本任务不动）

## 动画/快捷键现状

- 无动画库（仅 Tailwind keyframes：`pulse-slow/spin-slow/bounce-gentle`）。本任务已引入 **`motion` 12.40**（spike 期装入 `web/app/package.json`）。
- 无全局热键系统；`Escape` 已被 `immersive-mode.tsx` 占用（退出沉浸）——Cody 的 Esc 回收须 `open` 时才拦截，不抢沉浸。

## 已知问题（现状即重设计动因）

- 触发器平淡（Sparkles）、无吉祥物；widget 固定位、不可拖、不透明、不居中。
- widget 与全屏页两套渲染、共用 store；切换非连续。
- 无快捷键唤出/回收。

## spike 已验证（`app/cody-spike/`，一次性）

四形态状态机 + 居中横条→展开 + useDragControls 拖拽 + flying 展翅 + idle 微动作 + 单一持久 shell（**已消除回收巨型鹦鹉残影**，puppeteer 30/60/120ms 抓帧验证）。生产实现照搬此架构，落到 `components/cody/`。
