# T8-D：账户页视觉、反馈与加载态精修（K3 自主实施包）

你在独立 worktree `code-scalpel-wt-uiux-a-t8d-account` 工作，分支为 `feat/202607192147-kimi-uiux-lane-a-t8d-account`，基线为正式 UI/UX 分支 `f61cc3d83408cc395175a552952f2b64f357638e`。直接实施 T8-D 的 P04 #3—#7，不提问、不拆子任务。

## 仅可写白名单

1. `src/app/(dashboard)/account/page.tsx`
2. `src/__tests__/account/account-page.test.tsx`
3. 本 prompt。
4. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t8d-account.md`

不得改 messages、Avatar、auth store、API client、ConfirmDialog、按钮/卡片基础件、路由/布局、globals、配置、依赖、其它测试或页面。

## 不可破坏的真实行为

- 保留 `useAuthStore` 的 user/logoutAll、`api.auth.sessions()` 拉取/刷新、会话错误/空态、logout-all ConfirmDialog 和 pending 防重；不得改请求时机、API 或成功跳转行为。
- 头像风格仍须调用 `getAvatarStyle`、`setAvatarStyle(user.email, nextStyle)`，立即更新预览；不新增后端保存。
- 所有现有 i18n key 与外链归因必须保留。因本批禁止修改 messages，toast 可复用已存在且语义真实的 `account.avatarHint`，不可硬编码新文案或伪造 key。

## 必须完成的 P04 #3—#7

1. **#3 三段统一卡片**：个人资料、活动会话、头像风格这三个 section 统一为同一套 Card/边框/阴影/内边距节奏。优先消费既有 `src/components/ui/card.tsx` primitive 与 semantic token；不可新造全局组件或在三个位置复制互相偏离的裸色卡片。
2. **#4 头像区域**：头像选择项的选中态收敛到 accent/primary semantic token（不可保留 blue 裸色 ring/border）；网格为移动三列、sm 四列、`lg:grid-cols-7`，不可继续用 `md:grid-cols-7`。维持 `aria-pressed` 和标签可读性。
3. **#5 实时反馈**：选择一个不同或相同风格后，在原有本地持久化和即时预览不变的前提下，使用项目既有 `sonner` toast 给出一次明确反馈；只可使用已有翻译 `t('account.avatarHint')`，不得新增硬编码或 messages 改动。不得让 toast 阻塞选择或重复注册事件。
4. **#6 对比度与骨架**：将本页新增/调整的文字、边框、session status、error 与 skeleton 表面改为既有 semantic token 或足够对比的既有颜色；避免低对比 `gray-400` 作为关键信息。会话 skeleton 的卡/块圆角与真实会话容器一致，减少加载→内容的视觉跳变；保留 aria 语义。
5. **#7 用户未就绪**：替换当前仅一行 `account.loading` 的空白等待态为结构与真实页面一致的 loading skeleton（标题、资料卡、会话卡、头像选择区轮廓即可），有合适 `aria-busy`/status 文案，窄屏不溢出。它只能在 `user` 未就绪时显示，不能掩盖已登录后的错误或空会话。

## 测试（必须扩展现有文件，不新建其它测试）

使用现有 Vitest + Testing Library 写可观察契约，至少覆盖：

- user 未就绪时渲染可访问的结构 skeleton，而非旧单行 loading；
- 三段卡片统一的 token/class 结构与头像网格含 `lg:grid-cols-7`；
- 选择头像调用真实 `setAvatarStyle`，预览状态更新，并调用 toast（以最小 mock 检查）；
- 选中态不含 blue 裸色类且保留 `aria-pressed`；
- 会话 loading skeleton 的圆角/semantic 表面，且不破坏现有 refresh/logout confirm/pending 三个回归。

可为测试最小 mock `sonner`；不得将页面整体 mock 成静态字符串，不得用快照代替行为断言。

## 工作方式与禁令

- 先阅读白名单内页面、既有账户测试、Card/Skeleton 的只读接口后直接完整实现。
- 不运行 shell/terminal/Bash/Python/Node/Git/npm/pnpm/yarn/Vitest/typecheck/lint/build/服务/端口/浏览器/Docker/网络命令；不创建或调用 subagent；不 commit/push。
- 不用 `eslint-disable`、private Next import、`any`、全局 mock 或 workaround 规避真实行为。
- 完成后只写报告，精确列出文件、#3—#7 映射、测试契约、无法自行验证项与是否遵守禁令。不要虚称运行过命令。

交付简短摘要，Codex 会独立审计、测试、提交与推送。
