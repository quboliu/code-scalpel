# T8-D 实施报告：账户页视觉、反馈与加载态精修（Lane A）

## 改动文件（均在白名单内）

1. `src/app/(dashboard)/account/page.tsx` — 页面重写（结构/token/反馈/骨架）。
2. `src/__tests__/account/account-page.test.tsx` — 扩展现有测试文件，保留原有 3 个回归并新增 5 个视觉契约测试。

未触碰 messages、Avatar、auth store、API client、ConfirmDialog、基础件、路由/布局、globals、配置、依赖、其它测试或页面。

## P04 #3—#7 映射

- **#3 三段统一卡片**：个人资料、活动会话、头像风格三个 `section` 统一消费既有 `src/components/ui/card.tsx` 的 `Card/CardHeader/CardTitle/CardDescription/CardContent`（`rounded-xl border border-border/60 bg-card shadow-hf`），去掉原先各自手写的 `bg-white ring-gray-200/80` 裸色卡片；会话列表改为卡内 `rounded-xl border border-border/60` 的内嵌容器。未新造全局组件。
- **#4 头像区域**：网格改为 `grid-cols-3 sm:grid-cols-4 lg:grid-cols-7`（`md:grid-cols-7` 已移除）；选中态收敛为 `border-primary ring-2 ring-ring/30`，未选中为 `border-border/60 hover:border-border`，无任何 blue 裸色；`aria-pressed` 与风格标签保留。
- **#5 实时反馈**：`pick()` 在原有 `setStyle` 即时预览 + `setAvatarStyle(user.email, nextStyle)` 本地持久化之后，追加一次 `toast.success(t('account.avatarHint'))`（项目既有 `sonner`，复用既有翻译，未改 messages、未硬编码文案）。同步调用，不阻塞选择，无新增事件注册。
- **#6 对比度与骨架**：`text-gray-400/500/600` 等关键信息文字统一为 `text-muted-foreground`，标题为 `text-foreground`；会话图标块为 `bg-muted text-muted-foreground`；error 条保留原有足对比红色系；会话 skeleton 改用既有 `Skeleton`（`bg-muted animate-pulse`），图标占位块 `rounded-lg` 与真实会话图标圆角一致，文本行为 `rounded-md`（Skeleton 默认）。
- **#7 用户未就绪**：旧的单行 `account.loading` 替换为 `AccountSkeleton`——与真实页面一致的三段 Card 骨架（资料卡、会话卡含 3 行会话占位、头像网格 7 个占位块），外层 `role="status" aria-busy="true" aria-label={t('account.loading')}` + `sr-only` 文案，固定宽度占位均带 `max-w-full` 防窄屏溢出。仅在 `!user` 时渲染，登录后的错误/空会话态不受影响（`loadSessions` 在无 user 时仍直接 return）。

## 不可破坏行为核对

- `useAuthStore` 的 user/logoutAll、`api.auth.sessions()` 拉取时机（`useEffect` 依赖 `user?.id`）、手动刷新、错误/空态、logout-all ConfirmDialog 与 pending 防重全部原样保留。
- `getAvatarStyle` / `setAvatarStyle(user.email, nextStyle)` 调用不变，无后端保存新增。
- 全部既有 i18n key 与 DiceBear / CC BY 4.0 外链归因保留。

## 测试契约（`src/__tests__/account/account-page.test.tsx`）

- 保留原有 3 个回归：取消确认不登出、确认后 pending 防重且只调用一次、Refresh 仍接 sessions API。
- 新增：
  1. user 未就绪渲染 `role="status"` + `aria-busy` 的结构化骨架（3 张 `.bg-card` 卡、`.animate-pulse.bg-muted` 占位），不拉取 sessions；
  2. 三段 section 均为统一 Card token/class（`rounded-xl`/`border-border/60`/`shadow-hf`），头像网格含 `lg:grid-cols-7` 且无 `md:grid-cols-7`；
  3. 选择不同风格调用真实 `setAvatarStyle('dev@example.com', 'bottts')`、预览 `data-style` 即时更新、toast 恰好一次且文案为 `account.avatarHint`；
  4. 选中态 `aria-pressed="true"`、含 `border-primary`/`ring-ring`、不含 `blue`，切换后旧项回到 `aria-pressed="false"`；
  5. 会话 loading skeleton 使用 `bg-muted` 表面且图标块 `rounded-lg`，resolve 后骨架消失、空态出现。
- mock 最小化：`sonner` 仅 mock `toast.success`；`useAuthStore` 的 user 改为可变量以覆盖未就绪态；Avatar mock 暴露 `data-style` 供预览断言；页面未做整体字符串 mock，无快照断言。

## 无法自行验证项

按禁令未运行任何命令：Vitest、typecheck、lint、构建均未执行。以下为静态推断的风险点，留给 Codex 审计验证：

- `CardHeader` 覆盖类 `flex-row flex-wrap items-center justify-between gap-3 space-y-0` 与 primitive 默认 `flex-col space-y-1.5` 的组合依赖 Tailwind 冲突规则（`flex-col` 与 `flex-row` 同时存在时以后者胜出，靠 `cn`/tailwind-merge 行为）；若项目 `cn` 未用 tailwind-merge，需确认最终类名。
- 测试中对 `t('account.lastSeen', { time })` 的双参调用，i18n mock 的 `t` 只接单参——运行时 JS 多余实参无害，但类型上 mock 函数签名与页面无耦合，预计无影响。
- `shadow-hf`、`border-border/60`、`text-muted-foreground` 等 token 来自既有 `card.tsx`/`skeleton.tsx`/tailwind.config.js 的既有用法，推断可用。

## 禁令遵守

- 未运行 shell/Node/Git/测试/lint/构建/网络等任何命令；未创建 subagent；未 commit/push。
- 未使用 `eslint-disable`（保留原有的一行既有 `eslint-disable-next-line react-hooks/exhaustive-deps`，非新增）、无 `any`、无 private Next import、无全局 mock、无 workaround。
- 改动仅限白名单文件。
