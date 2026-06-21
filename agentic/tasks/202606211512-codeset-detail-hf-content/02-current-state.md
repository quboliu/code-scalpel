# 现状分析

## 已读资料

- `docs/hf-design-system.md`：确认 HF 化原则为亮底、去金、紧凑、复用 `hf/` 组件、大改不丢功能。
- 金标准页：
  - `web/app/src/app/(dashboard)/codesets/[id]/insights/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/profile/page.tsx`
- 共享组件：
  - `web/app/src/components/hf/Tag.tsx`
  - `web/app/src/components/hf/EmptyState.tsx`
  - `web/app/src/components/hf/CardSkeleton.tsx`
  - `web/app/src/components/hf/PageHeader.tsx`
- HF 参考：
  - `_reference/hugging-face-clone/app/datasets/ContentLayout/*`
  - `_reference/hugging-face-clone/app/datasets/TabsLayout/index.client.tsx`

## 当前实现位置

- `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx`
  - 完整 Q&A 交互页，包含任务 store、聊天消息、工具步骤、执行链、来源、图谱、查询结果、停止与重试。
  - 当前视觉还有 `muted` 卡、彩色能力 tag、琥珀错误态、松散卡片。
- `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx`
  - Agent 工作台，包含策略卡、代码分析卡、固定卡组、Composer、并发流式 session、MemoryPanel、历史会话。
  - 当前视觉使用较多渐变卡、彩色 icon、彩色记忆面板。
- `web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`
  - 仅从路由参数取 `projectId` 并渲染 `SpaceShell`。
  - 真正的文件树、工具栏、编辑器和状态在 `space/_components/*`，属于重交互工作区。
- `web/app/src/app/(dashboard)/codesets/[id]/upload/page.tsx`
  - 仅永久重定向回概览页，上传能力已迁入概览页弹窗。
- `web/app/src/app/(dashboard)/codesets/[id]/runs/page.tsx`
  - 当前工作树不存在该列表页路径。
  - `web/app/src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` 已存在，提供单次运行详情页；本任务不修改该详情页。

## 关键路径

- Q&A：`useTaskStore` 负责 QA 任务、消息、停止；页面只读 `tasks` 并发起 `startQATask`。
- Agent：React Query 读取项目、技能、任务历史；`api.agent.stream` 驱动流式 session；本地 state 保存多个活跃 session。
- Space：`layout.tsx` 将 `/space` 判定为 full-content 页面，父容器提供 `flex-1 overflow-hidden`；`SpaceShell` 内部负责滚动和编辑器高度。

## 已知问题

- Q&A 与 Agent 与 HF 金标准页视觉密度不一致。
- Agent 的大面积渐变卡片与去金/中性 HF 方向不一致。
- Q&A 的错误态仍偏琥珀色，能力 tag 和若干面板与金标准页的 `Tag`/中性边框不一致。
- `runs/page.tsx` 缺失，但现有 `api.generation.list/cancel/retry` 与 `RunListCard` 足以创建一个不改 shell 的 HF 风格列表页。

## 上下游影响

- 展示层改动不应影响 API 请求、任务 store、stream、路由跳转。
- Space 若只在 route boundary 加框，需要避免改变 `SpaceShell` flex/overflow 语义。
