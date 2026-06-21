# 现状分析

## 参考现状

- `docs/hf-design-system.md` 要求亮底、黑色主按钮、紧凑密度、共享 `hf/` 组件、只借 HF 皮不借骨。
- `/codesets`、`/diagram-sets`、`/market`、`/skills` 等金标准页已经采用：
  - `mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`
  - `PageHeader`
  - 左侧 `FilterRail`
  - 右侧搜索、排序、卡片网格
  - `AssetCard` / `AssetGrid` / `Tag` / `EmptyState` / `CardSkeleton`
- HF clone 参考强调白底、轻边框、紧凑列表、圆角搜索/按钮、左侧 facet rail。

## 目标页面现状

### `login/page.tsx`

- 已有完整登录逻辑：默认邮箱密码、`useAuthStore.login`、错误处理、登录成功跳转、语言切换、注册链接。
- 当前视觉使用琥珀渐变、琥珀提示、琥珀注册链接，与“去金”和亮底 HF 风格不一致。

### `register/page.tsx`

- 已有完整注册逻辑：显示名、邮箱、密码、确认密码、密码一致和长度校验、`useAuthStore.register`、错误处理、语言切换、登录链接、JWT 提示。
- 当前视觉同样使用琥珀渐变和琥珀链接，卡片密度偏旧。

### `tack/page.tsx`

- 页面本体是 6 个配置入口卡片，分别由多个 `useQuery` 读取工具、技能、工作流、记忆、配置、Hooks 统计。
- TACK 主标题和 tabs 在 `tack/layout.tsx` 中，页面本体未用 `hf/` 组件。
- 卡片使用 `Card` / `CardContent`，色块和统计保留，但不符合金标准 AssetCard 组合。

### `tasks/page.tsx`

- 页面本体使用 `useUnifiedTasks({ liveInterval: 3000 })` 聚合运行中任务、全部任务、统计、错误、刷新和停止任务。
- 功能包含 KPI、运行中任务列表、kind chip 筛选、各类型摘要、卡住任务预警。
- 主标题和 tabs 在 `tasks/layout.tsx` 中。页面本体使用 shadcn Card/Skeleton，未用 `FilterRail` / `AssetCard`。

### `assistant/page.tsx`

- 页面是 Cody 全屏深链入口：`useEffect` 中执行 `setForm('fullscreen')` 和 `loadConversations()`。
- 真正 UI 由全局 `components/cody/Cody.tsx` fixed overlay 渲染，页面只返回背景层。
- 若在页面本体实现聊天 UI，会和 Cody overlay 形成重复功能，因此只能做非侵入式 fallback 壳。

## 上下游

- `login/register` 影响未认证入口和语言切换体验。
- `tack` 依赖 `api.agent.*` 与 `api.hooks.list()`。
- `tasks` 依赖 `useUnifiedTasks`、`TaskRow`、`KIND_META`、`TASK_KINDS`。
- `assistant` 依赖 `useCodyStore` 和全局 dashboard layout 中的 `<Cody />`。

## 已知问题

- 目标页视觉与 HF 金标准不一致。
- 认证页存在琥珀主题色，与本次“去金”约束冲突。
- 由于用户禁止构建和安装依赖，本次不能用构建结果证明类型正确，只能做静态检查和差异审阅。
