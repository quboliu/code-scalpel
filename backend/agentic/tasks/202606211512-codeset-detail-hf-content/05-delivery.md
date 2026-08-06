# 交付总结

本任务已完成代码集详情标签页内部内容的 HF 化收敛，且没有修改外层详情 shell `layout.tsx` 与共享 `_components.tsx`。

## 页面处理结论

- `runs/page.tsx`：全 HF。当前列表页缺失，本任务新增轻量列表页，复用现有 `api.generation.list/cancel/retry` 与 `RunListCard`，包含 `PageHeader`、`Tag`、`EmptyState`、`CardSkeleton`、自动刷新运行中任务、刷新按钮、取消与重试动作。
- `upload/page.tsx`：保持原样。该路由是历史兼容 redirect，无内部内容可改；保留重定向功能，避免破坏历史书签。
- `space/page.tsx`：chrome-only。只在 route boundary 加中性 HF frame，保留 `SpaceShell` 文件树、上传、新建、重命名、删除、移动、编辑器、协作、保存、outline、padding 控制等核心。
- `qa/page.tsx`：chrome-only。保留 `useTaskStore`、提问、停止、重试、来源、图谱、查询表、执行链、保存为卡组、固定到 Agent；将页头、能力标签、聊天卡、空态、错误态、来源卡和表格统一成 HF 亮底中性风格。
- `agent/page.tsx`：chrome-only。保留 Composer、@ 引用、/ 命令、SSE stream、多会话、取消、历史载入、MemoryPanel、保存卡组、策略运行与分析卡跳转；将页头、策略卡、分析卡、固定卡、活跃会话、空态、历史列表改为 HF 中性密度。

## 闭环结论

已按约束完成展示层改动，未删除功能、数据读取、轮询、动作或中英双语文案。按用户要求未运行 Docker、build、npm/yarn/pnpm，未提交 Git。后续由评审者执行构建与截图验收。
