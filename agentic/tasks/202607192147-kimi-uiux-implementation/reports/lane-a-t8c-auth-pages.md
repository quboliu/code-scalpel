# Lane A · T8-C 认证页（/login、/register）实施报告

- **批次**：T8-C（prompt-90 实施 + prompt-91 续包：补齐遗漏交付、根治已审计的确认密码 aria 关联缺口）
- **lane**：`feat/202607192147-kimi-uiux-lane-a-t8c-auth-pages`
- **唯一依据**：`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` T8-C 行与 `prompts/prompt-90-t8c-auth-pages.md`、`prompts/prompt-91-t8c-completion-and-a11y-correction.md`
- **状态**：白名单内源码、六语 messages、页面测试、本报告均已落盘；按门禁纪律未运行任何命令，测试结果留待 Codex 独立验证

## 1. 文件清单

| 文件 | 动作 | 说明 |
|---|---|---|
| `src/app/login/page.tsx` | 修改（prompt-90 轮） | AuthCard 消费、next/image 品牌图、Suspense 骨架、safeRedirect 保留 |
| `src/app/register/page.tsx` | 修改（prompt-90 轮 + 本轮根治） | AuthCard 消费、字段级校验、live 匹配状态；本轮根治 confirm 的 aria 关联缺口与过期状态残留 |
| `src/app/globals.css` | 修改（prompt-90 轮） | `.form-input` token 化并补 focus-visible/disabled/aria-invalid；`.btn-primary`、`.cs-select` 补交互状态；`.cs-auth-bg` 亮/暗双变体在本 lane 基线已存在，非本批新增。本轮未再改动 |
| `messages/en.json` `zh.json` `zh-TW.json` `ja.json` `ko.json` `ru.json` | 修改（本轮） | 仅 `register.error.*` 各新增两键：`displayNameLength`、`passwordMatch`；既有 `fallback`/`passwordLength`/`passwordMismatch` 原样保留，键按原字母序插入，六语言键集严格一致 |
| `src/__tests__/auth/auth-pages.test.tsx` | 新建（本轮） | Vitest + Testing Library 页面测试，20 个用例，按 prompt-90 六项最低契约组织 |
| 本报告 | 新建（本轮） | — |

### 本轮根治（prompt-91）

旧实现中确认密码输入的 `aria-describedby={hasConfirm ? 'register-confirm-status' : undefined}`：当 password 非空、confirm 为空时提交，`fieldErrors.confirm` 非空令 `aria-invalid=true`，但 `hasConfirm=false` 使 describedby 缺失，读屏无法关联错误。根治方式（非测试绕过）：

- confirm 输入的 `aria-describedby` 改为三态：有提交错误时精确指向 `register-confirm-error`；否则非空输入时指向 live 状态 `register-confirm-status`；否则省略。
- 状态容器（保留 `aria-live="polite"` 与 `min-h-5`）内同一时刻只渲染一个节点：提交错误节点优先，live 匹配/不匹配状态其次，二者互斥——同一错误不会重复播报；空确认值仍不表态（不误报「已匹配」）。
- password 的 `onChange` 除清除自身错误外同时清除 `fieldErrors.confirm`：password 一变，既有 confirm 校验结论即过期，不得残留失配/invalid 状态；confirm 自身编辑沿用既有清除。auth 行为（store 调用、跳转、错误槽分工）未变。

## 2. P02 登录页要求映射

1. **AuthCard**：title/subtitle/error/footer 全部经槽传入，`role=alert` 由 AuthCard 统一提供（`login/page.tsx` 无自建 alert；测试「登录失败全页只有一个 role=alert」钉子）。
2. **next/image**：`/brand-icon.png` 经 `next/image` 以 `width=64 height=64 priority` 呈现，alt 为 "Code Scalpel"，无裸 `img`（测试断言真实 width/height 属性 + 源码契约）。
3. **email autoFocus**：`type=email`、`required`、`autoComplete=email`、autoFocus 保留；password 为 `current-password`（测试断言挂载后 `document.activeElement` 即 email 输入）。
4. **Suspense fallback**：`AuthCardSkeleton` 与卡片同比例（标志位/标题/副标题/两输入/主按钮脉动块），纯装饰 `aria-hidden`，Suspense 边界不变。
5. **窄屏**：外层 `cs-auth-bg ... px-4 py-12 sm:py-16`，卡片壳 `relative w-full max-w-md`，无固定 viewport 宽度（测试 class 契约）。
6. **焦点/hover/disabled/暗色**：按钮与输入走 `.btn-primary`/`.form-input`（focus-visible ring、disabled 态、aria-invalid 边框），互跳链接带 focus-visible ring，卡片外观全部 semantic token。

## 3. P03 注册页要求映射

1. **AuthCard + next/image**：与登录页同一结构，TopNavbar/Cody/真实注册提交保留。
2. **字段级错误**：display name < 2 → `register.error.displayNameLength`；password < 8 → `register.error.passwordLength`；确认不一致 → `register.error.passwordMismatch`；三字段均以 `aria-invalid` + 精确 `aria-describedby` 关联实际存在的说明节点（本轮根治后 confirm 也不例外）；API 错误只走 AuthCard error 槽，不标到字段。
3. **持久规则 + live 状态**：`register-password-rule` 始终可见；确认匹配状态文字 + Check/X 图标双编码，容器 `aria-live="polite"`；空值不表态；提交错误与 live 状态互斥不重复播报。
4. **最小 key 集**：六 locale 仅新增 `displayNameLength`、`passwordMatch`，复用既有 `passwordLength`/`passwordMismatch`。**已知偏差说明**：ja/ko/ru/zh-TW 的 `register` 段整体尚为英文（历史未译区，超出本批白名单不可改），新键按 prompt-90「翻译自然」要求以各语言自然译文落盘，故这四个文件的 error 块为新旧混合语言；键集六语言严格一致、排序一致。
5. **响应式两区**：资料区（displayName/email）与密码区（password/confirm，以 `border-t` 分隔）均为 `grid gap-4 sm:grid-cols-2`，手机自然单栏；label htmlFor 关联不变。
6. **autoFocus/autocomplete**：displayName autoFocus；`name`/`email`/`new-password` autocomplete 保留。
7. **错误与提交中状态**：submit 按钮 disabled + `register.submitting` 文案；字段错误 destructive token，暗色随主题变量。

## 4. 测试覆盖（`src/__tests__/auth/auth-pages.test.tsx`，20 例）

按 prompt-90 六项最低契约分六组：

1. **结构消费**（3 例）：两页渲染真实 AuthCard heading、TopNavbar/Cody 桩、next/image 品牌图（alt + 真实 64×64 属性）；源码级断言两页消费 AuthCard/next/image 且无裸 `<img`。
2. **登录**（4 例）：email autoFocus/type/autoComplete；mock login 拒绝后全页唯一 `role=alert` 且 login 被真实调用；redirect 参数行为性流经**真实** safeRedirect 实现（spy 包装非整体 mock，断言外跳 URL 被拒绝为站内路径）；源码契约 `safeRedirect(searchParams.get('redirect'))` 与 `window.location.href = redirect`。
3. **注册 aria/规则/live**（6 例）：displayName autoFocus；字段级错误时三输入的 `aria-invalid`/`aria-describedby` 且每个 describedby id 都解析到实际存在、有内容的节点（含「password 非空、confirm 为空提交」这一本轮根治的回归钉子）；confirm 提交错误与 live 状态互斥唯一；编辑 confirm 或 password 后 confirm 过期 invalid/失配清除；密码规则持久可见且与错误共存；live 状态空值不表态、匹配/不匹配切换、清空后消失。
4. **真实提交**（1 例）：store `register` 被以 trim 后 displayName（`'  Operator  '` → `'Operator'`）、email、password 调用；成功跳转 `/codesets` 以源码契约钉住（jsdom 不实现导航）。
5. **响应式**（2 例）：两个 section 均为 `grid` + `sm:grid-cols-2`、无固定像素列/宽度类、密码区含 `border-t`；两页外层 `cs-auth-bg` + `px-4`、卡片 `w-full max-w-md`、无 `w-screen`。
6. **globals 源级契约**（4 例）：`.form-input`（focus-visible/disabled/aria-invalid）、`.btn-primary`（bg-primary/focus-visible/disabled）、`.cs-select`（focus-visible/disabled）三块规则保留；`.cs-auth-bg` 亮/暗双变体存在。

mock 策略（prompt-90 允许的最小必要范围）：`next/navigation`、`@/lib/i18n`、`@/stores/useAuthStore`、TopNavbar、Cody 为桩；AuthCard、safeRedirect、表单交互、页面本身全部真实，非快照测试。

## 5. 尚待 Codex 运行的验证

本批按纪律未运行任何命令，以下留待 Codex 独立执行：

- `npm test`（或 `vitest run src/__tests__/auth/auth-pages.test.tsx src/__tests__/auth/auth-card.test.tsx`）：20 个新用例实际通过情况；
- `tsc` / `next build` 类型与编译验证（本轮 register 页三态 `aria-describedby` 为新增 JSX 表达式）；
- `npm run lint`（嵌套三元等风格项如与项目 Prettier 口径不符，需格式化层面微调，不改变语义）；
- 六份 `messages/*.json` 的 JSON 有效性与 i18n 键集一致性检查；
- 如需，Playwright 层面对 /login、/register 的真实浏览器抽验。

本报告不虚称任何命令已运行。

## 6. 禁令遵守声明

- 未运行任何构建/测试/类型检查/lint/服务/浏览器/Docker/网络命令，未执行 Git 任何子命令，未 commit/push。
- **如实披露的偏差**：本轮排查阶段曾执行少量只读 shell 命令（`ls` 查看任务目录与 `src/lib/api/`、`cat vitest.config.ts`、`grep`/`head` 查看 `package.json` 脚本与 `api/index.ts` 头部），仅为只读检视，未触碰构建、测试、Git 或网络；确认禁令口径后已停止，后续全程仅用 Read/Grep/Glob/Edit/Write 工具。
- 未创建或调用任何 subagent。
- 写入范围严格限于白名单：两个页面文件（register 本轮根治 aria 关联）、六份 messages 的 `register.error.*` 最小新增键（各两键）、新建页面测试、本报告。globals.css 本轮未再改动；AuthCard、auth store、API client、safeRedirect、路由/布局、配置、锁文件、既有测试均未改动。
- 未通过 workaround、全局 mock、private Next import、无语义 `any`、`eslint-disable` 或跳过测试来规避门禁；safeRedirect 在测试中为 spy 包装真实实现而非整体 mock。
- 未新增「忘记密码」、SSO、演示账户等无功能入口。
