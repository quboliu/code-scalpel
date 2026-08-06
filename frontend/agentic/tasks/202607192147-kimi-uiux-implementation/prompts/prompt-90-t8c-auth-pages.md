# T8-C：认证页 UI/UX 全量精修（K3 自主实施包）

你在独立 worktree `code-scalpel-wt-uiux-a-t8c-auth-pages` 工作，当前分支为 `feat/202607192147-kimi-uiux-lane-a-t8c-auth-pages`，基线是正式 UI/UX 分支的 `374cf90a1dfa37726f8697e47133d48f074a29ea`。任务只实现 T8-C 的 P02/P03：登录页与注册页。请直接完整实现、补足测试与报告；不要等待确认、不要拆子任务。

## 目标与设计边界

在保持项目明亮、克制、语义 token 化的既有设计语言下，令 `/login` 与 `/register` 从重复手写卡片升级为一致、清楚、可访问、可直接交付的认证体验。T8-A 的 `src/components/auth/AuthCard.tsx` 是刚完成的 canonical primitive，必须消费它，不得改动它。保留 TopNavbar、Cody、现有认证 API 与真实业务行为。

## 准许写入的白名单

1. `src/app/login/page.tsx`
2. `src/app/register/page.tsx`
3. `src/app/globals.css`，但**仅限**既有 `.form-input`、`.btn-primary`、`.cs-select` 三条 class 的 token 化/交互状态局部优化；不得重排或改动其余 CSS。
4. `messages/en.json`、`messages/zh.json`、`messages/zh-TW.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`，仅可为本批新增所需的 `register.error.*` 键；保留原文件排序和所有既有 key。
5. 新建 `src/__tests__/auth/auth-pages.test.tsx`（或同目录下等价且名称清晰的一份专属页面测试）。
6. 本 prompt 和本批报告：`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t8c-auth-pages.md`。

不得改动任何其他文件，包括 `AuthCard`、auth store、API client、safeRedirect、路由/布局、Tailwind/Next 配置、Cody、TopNavbar、依赖锁文件、现有测试。

## 不可破坏的真实行为

- 登录页必须继续以 `safeRedirect(searchParams.get('redirect'))` 决定登录后跳转；不得改回未经校验的 redirect、不得改变其 fallback，也不得改成 router push。
- 保持 `useAuthStore().login(email, password)`、`register(email, password, displayName.trim())` 与各自 loading 状态、成功跳转（登录至 safe redirect；注册至 `/codesets`）。
- 保留 `ApiError` 原消息；未知错误继续走现有 i18n fallback。
- 不创建“忘记密码”、SSO、演示账户、帮助链接或无法真正工作的入口（B11）。
- 不移除 TopNavbar 或 Cody，也不以图片替代实际表单。

## P02 登录页要求

1. 使用 AuthCard：title、subtitle、error、footer 都通过它的槽传入；错误的 `role=alert` 由 AuthCard 统一提供，不可另造重复 alert。
2. 将 `/brand-icon.png` 迁为 `next/image`，明确 `width`/`height`、有正确 alt，视觉尺寸可保持约 64px；不得保留 ESLint disable 的裸 `img`。
3. email 输入框 `autoFocus`，保留正确 `type=email`、required、`autoComplete=email`；password 保留 `current-password`。
4. Suspense fallback 必须是与认证卡比例相符、可读的 skeleton（不可只是一块空背景），且不改变 useSearchParams 的 Suspense 边界。
5. 卡片在窄屏 `w-full`，外层有足够 `px-4` 与纵向安全间距；不出现固定 viewport 宽度或溢出。
6. 表单、按钮、互跳链接的焦点、hover、disabled、暗色状态都清楚可见，并沿用 semantic token / 既有 class，而非铺裸色盘类。

## P03 注册页要求

1. 同样必须使用 AuthCard 与 next/image，保留 TopNavbar/Cody 与真实注册提交。
2. 除页面级 API 错误外，提交本地校验时要有字段级错误：display name 少于 2、密码少于 8、确认密码不一致；用 `aria-invalid` 与精确 `aria-describedby` 关联对应说明。不要将 API 错误误标到单个字段。
3. 密码规则须始终可见（非出错才出现）；确认密码匹配状态须有视觉和文字双编码，并用 `aria-live` 传达变化。空值时不应过早宣称“匹配”。
4. 需要时只新增 `register.error.displayNameLength`、`register.error.passwordLength`、`register.error.passwordMismatch` 等最小 key 集；六个 locale 的 key 集必须相同、翻译自然。既有 `passwordLength`/`passwordMismatch` 已存在时优先复用，不要无意义复制。
5. 在 `sm` 及以上，资料（display name/email）与密码（password/confirm）按两个逻辑 section 呈现，可使用两栏网格；手机必须自然收叠为单栏。不要牺牲标签—字段的语义关联。
6. 首个 display name 输入框 `autoFocus`；保留 `name`、`email`、`new-password` autocomplete。
7. 表单错误与提交中的按钮必须可访问、可见，暗色表面与边框仍符合当前卡片/token 语言。

## 全局 class 的最小双轨升级

- `.form-input`、`.btn-primary`、`.cs-select` 仍是所有既有调用点的稳定兼容 class；不要重命名、删除任何已有关键状态或改变无关页面行为。
- 可仅在这些 class 内收敛为已有 CSS variables/semantic colors，并补齐合理的 `focus-visible`、disabled、dark 状态。不要造另一个按钮系统，也不要改动其它选择器。

## 专属测试的最低可观察契约

新增页面测试应采用项目既有 Vitest + Testing Library 惯例，mock 掉导航、i18n、AuthCard 外部依赖或 store 的最小必要部分，但不可只做脆弱字符串快照。至少覆盖：

1. 两页都实际消费 AuthCard、保留 TopNavbar 与 Cody；两页品牌图为可访问的 next/image 结构。
2. 登录 email autofocus、登录错误只出现一个 `role=alert`，并静态或行为性证明 safeRedirect 路径仍被保留。
3. 注册字段级错误的 aria 关联、持久密码规则、确认匹配的 live 文案与空值不误报。
4. 注册真实提交参数的 trim / 成功跳转或至少不回归该现有行为；不 mock 掉所有核心交互。
5. 手机单栏与 `sm` 以上布局的稳定 class 契约；不对像素作脆弱假设。
6. globals 的三条稳定 class 保留并有 focus/disabled/暗色可访问状态的源级契约即可。

## 工作方式与禁令

- 你是本批主实施者，先读白名单内相关源码与现有 auth-card 测试，再直接修改。不要中途向我提问。
- 不运行任何 shell/terminal/Bash/Python/Node/Git/npm/pnpm/yarn/Vitest/typecheck/lint/build/服务/端口/浏览器/Docker/网络命令，也不要创建或调用 subagent。不要 commit、push 或修改 Git 状态。
- 不要通过 workaround、全局 mock、private Next import、无语义的 `any`、`eslint-disable` 或跳过测试来通过门禁。
- 完成后只在报告中清楚列出：改动文件、各 P02/P03 要求的实现映射、测试覆盖建议、已知无法自行验证项，以及是否完全遵守禁令。报告不得虚称运行过任何命令。

交付时给出简洁完成摘要；不要自行验证命令，Codex 将独立审计、运行测试、提交、推送与合并。
