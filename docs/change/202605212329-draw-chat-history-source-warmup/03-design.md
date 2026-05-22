# 03 方案设计

## 文档信息

- Task ID: 202605212329-draw-chat-history-source-warmup
- 需求标题: Draw 左侧对话折叠、历史记录与 Source 冷启动优化
- 日期: 2026-05-21
- 负责人: Codex

## 1. 设计目标

- 左侧 AI 面板可折叠并可恢复。
- Draw AI 对话具备本地最近会话列表。
- Source 首次点击前预加载 Monaco，降低等待。
- 不改后端接口，不停止任何服务。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 前端本地 localStorage 保存最近会话，布局用已有 collapsed 状态，Monaco idle 预加载 | 改动小、不依赖后端、能快速解决体验问题 | 历史只在当前浏览器可见 | 采用 |
| B | 后端新增 Draw 会话 API | 可跨设备同步 | 涉及接口/数据结构，范围大 | 不采用 |
| C | 只隐藏折叠按钮和历史需求 | 风险低 | 不满足用户需求 | 不采用 |

## 3. 最终方案

### 3.1 左栏折叠

- `AIChat` 增加 `onCollapse` prop，折叠按钮调用该回调。
- `RightPanel` 透传 `onCollapse`。
- `DrawShell` 使用 `toggleCollapsed('left')` 接线。
- `ResizableShell` 增加 `leftCollapsed/onLeftExpand`：
  - 未折叠时保持原有 `react-resizable-panels` 布局。
  - 折叠时渲染 48px 左侧 rail，提供展开按钮，右侧画布占满剩余空间。

### 3.2 历史会话

- 新增 `lib/chat-history.ts`，localStorage key 保存最近 20 个会话。
- 每个会话包含 `id/title/engine/projectId/messages/createdAt/updatedAt`。
- `useDrawAgentChat` 负责：
  - 加载本地历史列表。
  - 发送第一条消息时创建会话。
  - 消息变化时持久化当前会话。
  - 提供 `startNewConversation/loadConversation`。
- `AIChat` 头部增加历史入口，展开后列出最近会话；点击恢复消息。

### 3.3 Source 预加载

- `CodeEditorPanel` 导出 `preloadCodeEditor()`，内部复用同一个 dynamic import promise。
- `DrawShell` 首屏后通过 `requestIdleCallback` 或 `setTimeout` 预加载。
- 点击 Source 时先调用 `preloadCodeEditor()` 再打开浮窗。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `AIChat` 折叠和历史入口 | 修复左侧按钮与历史缺失 |
| 代码 | `useDrawAgentChat` 会话状态 | 支持本地历史恢复 |
| 代码 | `ResizableShell` 折叠布局 | 左侧 rail + 右侧填充 |
| 代码 | `CodeEditorPanel` 预加载函数 | 优化 Source 冷启动 |
| 文档 | 本任务 5 份交付文档和命令记录 | 满足仓库流程 |

## 5. 接口 / 数据结构 / 配置变更

- 接口变更: 无。
- 数据结构变更: localStorage 新增 `drawV3ChatConversationsV1`。
- 配置变更: 无。

## 6. 兼容性影响

- 现有后端 API 不受影响。
- 现有聊天发送链路不变。
- 没有历史记录的浏览器会从空列表开始。
- 折叠状态继续复用已有 layout localStorage。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 历史会话写入频繁 | localStorage 写入压力 | 限制最近 20 个会话，消息变化才写 | 浏览器性能 |
| 左栏折叠后画布尺寸变化 | Canvas 需重新布局 | 使用普通 flex 布局，右侧自然重算宽度 | 画布显示 |
| Monaco 预加载影响首屏 | 首屏资源竞争 | idle 后预加载 | 首屏响应 |

## 8. 回滚方案

1. 回退本任务修改的 Draw 前端文件。
2. 如需清理本地历史，可删除浏览器 localStorage key `drawV3ChatConversationsV1`。
3. 重新运行构建和 `3004` 审阅验证。

## 9. 验证方案

- `npm run build` 编译验证。
- 浏览器探测：
  - 点击折叠按钮前后左栏宽度变化。
  - 创建/恢复历史会话。
  - Source 预加载后首次打开耗时对比。
- 不停止任何服务。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 `/draw` 前端与本任务文档。
- 需补充事项: 后续若要跨设备历史，需要单独设计服务端会话存储。
