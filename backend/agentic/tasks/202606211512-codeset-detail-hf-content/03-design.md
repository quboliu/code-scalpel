# 方案设计

## 候选方案

### 方案 A：全面重写页面结构

优点：可一次性做到高度统一。  
缺点：Q&A、Agent、Space 都是重交互/流式页面，全面重写会显著提高功能回归风险。

### 方案 B：Chrome-only HF 化

优点：保留业务逻辑和交互核心，主要调整页头、section、卡片、tag、空态、错误态和边框密度，风险低。  
缺点：部分内部组件仍保留原交互结构，视觉不会彻底等同普通信息页。

## 最终方案

采用方案 B。对重交互页只做 chrome-only；对纯重定向页保持行为不变；对缺失路径记录阻塞。

## 实施切片

1. 文档与现状确认：建立任务目录，记录需求、现状、设计。
2. Q&A chrome-only：
   - 引入 `Tag` 与 `EmptyState`。
   - 能力指示改为 HF `Tag`。
   - 主容器、聊天卡、来源卡、折叠区、表格、错误态使用中性边框、白底和紧凑间距。
   - 保留 `useTaskStore`、提问、停止、重试、保存、固定、图谱、查询结果。
3. Agent chrome-only：
   - 引入 `Tag` 与 `EmptyState`。
   - 策略卡和代码分析卡去大面积渐变，改为中性 section/card。
   - Pinned、active session、history、memory recall 的 chrome 收敛。
   - 保留 Composer、SSE、session 状态、取消、历史载入、保存卡组。
4. Space route boundary：
   - 保留 `SpaceShell` 核心。
   - 如改动，仅加不破坏 flex/overflow 的中性 HF frame。
5. Upload/runs：
   - `upload/page.tsx` 保持永久 redirect 功能。
   - `runs/page.tsx` 缺失，新增一个轻量列表页，复用现有 generation list/cancel/retry API 与 `RunListCard`，不改 shell、不新增 tab。
6. 验证：
   - 不运行构建、Docker、npm。
   - 做静态 diff 和文本检查，确认禁止文件未编辑、关键功能入口仍存在。

## 变更点

- 预计修改：
  - `web/app/src/app/(dashboard)/codesets/[id]/runs/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`
- 保持不变或仅记录：
  - `web/app/src/app/(dashboard)/codesets/[id]/upload/page.tsx`

## 接口与数据结构

无接口、路由契约、API payload 或数据结构变更。

## 兼容性

- 保留原有路由与事件处理。
- 保留 upload 旧路由 redirect，避免历史书签 404。
- 不改 shell tab activation。

## 回滚方案

若评审截图发现样式问题，可按本任务 diff 回退目标页面展示层改动；由于无数据结构变更，不涉及数据库或后端回滚。

## 验证方案

- 静态检查：`git diff --check`。
- 搜索检查：确认禁止文件未改，目标页面仍包含关键处理函数与 API/store 调用。
- 不执行用户禁止的 build/npm/docker。
