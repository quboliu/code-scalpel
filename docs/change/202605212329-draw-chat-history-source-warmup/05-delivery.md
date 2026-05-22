# 05 交付总结与闭环

## 文档信息

- Task ID: 202605212329-draw-chat-history-source-warmup
- 需求标题: Draw 左侧对话折叠、历史记录与 Source 冷启动优化
- 日期: 2026-05-21
- 负责人: Codex

## 1. 变更说明

### 1.1 改了什么

- 修复 AIChat 左侧面板折叠按钮：
  - 折叠按钮接入 `toggleCollapsed('left')`。
  - 折叠后显示 48px 左侧 rail 和“展开 AI 助手”按钮。
- 增加本地历史会话：
  - 新增 localStorage 持久化模块 `drawV3ChatConversationsV1`。
  - AIChat 增加“历史对话”入口。
  - 支持恢复最近会话消息。
- 优化 Source 冷启动：
  - `CodeEditorPanel` 导出 `preloadCodeEditor()`。
  - `/draw` 首屏空闲后预加载并隐藏挂载 Monaco 编辑器。
  - 点击 Source 时可复用已预热的 Monaco 资源。

### 1.2 为什么这么改

折叠按钮原本只渲染图标，没有行为；聊天消息只保存在内存中，新对话或刷新后无法恢复；Source 使用 Monaco 动态加载，首次点击承担初始化成本。新方案复用已有布局状态，使用本地持久化保存轻量会话，并把 Monaco 初始化移到用户点击前的空闲期。

### 1.3 改动文件

- `web/app/src/app/(dashboard)/draw/DrawShell.tsx`
- `web/app/src/app/(dashboard)/draw/components/CodeEditorPanel.tsx`
- `web/app/src/app/(dashboard)/draw/components/chat/AIChat.tsx`
- `web/app/src/app/(dashboard)/draw/components/layout/ResizableShell.tsx`
- `web/app/src/app/(dashboard)/draw/components/layout/RightPanel.tsx`
- `web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts`
- `web/app/src/app/(dashboard)/draw/lib/chat-history.ts`
- `docs/change/202605212329-draw-chat-history-source-warmup/*`

### 1.4 配置/接口/数据变更

- 配置变更: 无。
- 接口变更: 无。
- 数据变更: 浏览器 localStorage 新增 `drawV3ChatConversationsV1`。
- 部署脚本变更: 无。

### 1.5 回滚预案

回退上述前端文件即可；如需清理本地历史，可删除浏览器 localStorage key `drawV3ChatConversationsV1`。没有数据库迁移。

## 2. 闭环验收

| 验收项 | 是否完成 | 证据 |
| --- | --- | --- |
| 左侧对话框收起按钮有效 | ✅ 完成 | 症状级验证：381px -> 48px rail |
| 有历史对话记录 | ✅ 完成 | AIChat 可打开“历史对话”列表 |
| 历史对话可恢复 | ✅ 完成 | 点击历史项后用户/助手消息均恢复 |
| Source 冷启动优化 | ✅ 完成 | 预热后点击到可见 Monaco ready 约 `18ms` |
| 不停止任何服务 | ✅ 完成 | 只新增 `3006` 审阅环境，未停止任何已有服务 |

## 3. 验证证据

- `git diff --check` 通过。
- `npm run build` 通过。
- 3006 headless Chromium 症状级验证通过。

## 4. 遗留问题

- 历史会话当前仅保存在当前浏览器 localStorage，不跨浏览器和设备同步。
- `3004`、`3005` 是前序审阅 dev server，因用户要求不停止任何服务，本任务没有关闭。

## 5. 上线建议

可以进入人工审阅。用户要求节省资源后，已停止本任务新增的 `3006` 审阅服务；当前复用端口为 `http://192.168.67.3:3005/draw`，检查返回 HTTP 200。`3004` 仍未停止，因用户要求不要停止任何服务。
