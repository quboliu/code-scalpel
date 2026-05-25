# 01 需求分析

## 文档信息

- Task ID: 202605212329-draw-chat-history-source-warmup
- 需求标题: Draw 左侧对话折叠、历史记录与 Source 冷启动优化
- 日期: 2026-05-21
- 负责人: Codex
- 关联需求/工单: 用户对话反馈

## 1. 需求背景

用户在审阅 `/draw` 模块时反馈仍有三个问题未解决：左侧对话框的收起按钮无效，缺少历史对话记录，Source 按钮冷启动加载时间较长。上一轮已部署到 `3004`，本轮在不停止任何已有服务的前提下继续修复。

## 2. 目标与非目标

### 2.1 目标

- 修复左侧 AI 对话栏收起按钮，使其能实际折叠并提供恢复入口。
- 为 Draw AI 对话增加本地历史会话记录，支持新建会话、查看最近会话、恢复历史会话。
- 优化 Source 首次打开体验，提前预加载 Monaco 相关代码，降低点击后的等待时间。
- 保持现有 `3004` 审阅环境持续可用，不停止任何已有服务。

### 2.2 非目标

- 不新增后端会话接口。
- 不改动数据库结构。
- 不实现跨设备同步的云端历史会话。
- 不停止、替换或重启 `3000`、`3001`、`3002`、`3003` 或其他已有服务。

## 3. 输入与输出

### 3.1 输入

- 用户输入: 左侧折叠无效、缺少历史会话、Source 冷启动慢。
- 系统输入: 当前 Draw 前端源码、本地 `3004` 审阅环境、浏览器 localStorage/IndexedDB 能力。
- 依赖输入: React state、Next dynamic import、已有 `useLayoutPersistence`。

### 3.2 输出

- 页面输出: 左侧栏可折叠/展开；AIChat 有历史会话入口；Source 首次打开等待降低。
- 数据输出: localStorage 保存 Draw AI 本地会话历史。
- 日志/指标输出: 不新增生产日志；本任务记录浏览器探测耗时。

## 4. 影响范围

### 4.1 涉及模块

- `web/app/src/app/(dashboard)/draw/DrawShell.tsx`
- `web/app/src/app/(dashboard)/draw/components/layout/ResizableShell.tsx`
- `web/app/src/app/(dashboard)/draw/components/layout/RightPanel.tsx`
- `web/app/src/app/(dashboard)/draw/components/chat/AIChat.tsx`
- `web/app/src/app/(dashboard)/draw/hooks/useDrawAgentChat.ts`
- `web/app/src/app/(dashboard)/draw/components/CodeEditorPanel.tsx`
- 新增 Draw chat history 本地持久化模块。

### 4.2 涉及接口

- 不新增或修改后端接口。

### 4.3 涉及配置

- 无配置变更。

### 4.4 涉及数据/存储

- 新增 localStorage key，用于保存 Draw AI 本地对话历史。

### 4.5 涉及部署/运维

- 继续使用 `3004` 审阅环境；不停止任何已有服务。

## 5. 约束条件

- 技术约束: 只做前端本地持久化，不引入新包。
- 验证约束: 可以使用 `3004` 本任务审阅环境；不得停止任何服务。
- 兼容性约束: 现有 AI chat SSE 发送链路不能被破坏。
- 性能约束: Source 预加载应在首屏后空闲时执行，避免拖慢 `/draw` 首屏。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| localStorage 历史过多 | 占用浏览器存储 | 中 | 限制最近会话数量 |
| Source 预加载影响首屏 | 首屏加载变慢 | 低 | 使用 idle callback / setTimeout 延迟预加载 |
| 折叠左栏改变布局 | 影响画布尺寸 | 中 | 折叠时提供窄 rail，右侧占满剩余空间 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 左侧收起按钮有效 | 点击后左侧 AI 面板宽度明显缩小，并能展开恢复 |
| AC-2 | 历史会话可见 | AIChat 出现历史入口，并能列出本地最近会话 |
| AC-3 | 历史会话可恢复 | 点击历史会话后恢复对应消息列表 |
| AC-4 | Source 冷启动优化 | 点击 Source 前已开始预加载 Monaco；首次 ready 时间应低于未预加载基线或至少有明确预热路径 |
| AC-5 | 不停止服务 | 不停止任何已有服务 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 云端会话同步不在本任务范围。
- 是否存在阻塞: 无。
