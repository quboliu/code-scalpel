# 02 现状分析

## 文档信息

- Task ID: 202605212329-draw-chat-history-source-warmup
- 需求标题: Draw 左侧对话折叠、历史记录与 Source 冷启动优化
- 日期: 2026-05-21
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `components/chat/AIChat.tsx` | 左侧 AI 对话 UI，含折叠按钮、新对话按钮、消息列表 | 是 |
| `hooks/useDrawAgentChat.ts` | AIChat 内存消息状态与 SSE 发送 | 是 |
| `components/layout/ResizableShell.tsx` | 左右分栏布局 | 是 |
| `DrawShell.tsx` | 组合布局、source 浮窗、布局持久化 | 是 |
| `components/CodeEditorPanel.tsx` | Source Monaco 编辑器动态加载 | 是 |
| `hooks/useLayoutPersistence.ts` | 已有 collapsed 状态，但当前没有接入左栏 UI | 复用 |

## 2. 当前数据流 / 调用链

```text
DrawShell
  -> useLayoutPersistence() 读取 collapsed 状态
  -> ResizableShell(left=RightPanel, right=CanvasArea)
  -> RightPanel
  -> AIChat
  -> useDrawAgentChat() 持有 messages 内存状态

TopToolbar Source
  -> setSourceOpen(true)
  -> FloatingSourcePanel
  -> CodeEditorPanel
  -> dynamic import('@monaco-editor/react')
```

## 3. 症状级探测结果

探测环境：`http://127.0.0.1:3004/draw`，headless Chromium。

| 症状 | 探测结果 |
| --- | --- |
| 折叠按钮无效 | 点击前左栏宽度 `381px`，点击后仍为 `381px` |
| 缺少历史记录 | 页面按钮列表中没有历史/History/会话入口 |
| Source 冷启动慢 | Source 浮窗框架约 `59ms` 出现，Monaco `.monaco-editor` 首次 ready 约 `2477ms` |

## 4. 当前实现机制

- `AIChat` 的“折叠”按钮只渲染 icon，没有 `onClick`。
- `useLayoutPersistence` 已经有 `collapsed.left` 与 `toggleCollapsed('left')`，但 `DrawShell` 没有把它传给左栏。
- `ResizableShell` 始终渲染左 Panel，未根据 collapsed 状态改变布局。
- `useDrawAgentChat` 的 `messages` 是 `useState([])`，没有持久化，也没有会话列表。
- `CodeEditorPanel` 使用 Next `dynamic()` 在 Source 浮窗打开后才加载 Monaco。

## 5. 已知问题

- UI 展示了折叠按钮但不执行任何动作。
- 新对话按钮会清空当前内存消息，旧对话无法找回。
- Source 首次点击承担 Monaco chunk 下载/解析/初始化成本，冷启动体感慢。

## 6. 上下游影响

- 折叠逻辑影响 Draw 左右分栏布局。
- 历史会话持久化影响 AIChat 状态管理，但不改变 SSE API。
- Source 预加载影响前端资源加载时机，不改变编辑器功能。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 已有布局状态未接线；聊天状态没有持久化；Monaco 没有预热。
- 后续设计重点: 复用 `useLayoutPersistence`，新增本地会话存储，给 Monaco 增加 idle 预加载。
