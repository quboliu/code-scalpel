# F-GLOBAL-2 实施 packet（Kimi K3）

本 session 是 F-GLOBAL-1 经 Codex review/修正/定向验证后才能开的「新 session」。只实施 D1 全局 404、D2 global-error、D3 dashboard error；不重做 T2-A/T2-B。

## 1. 强制环境护栏

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-global`
- 唯一允许分支：`feat/202607192147-kimi-uiux-foundation-global`
- 开始时只用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 取证。本 session 预期已有 F-GLOBAL-1 的已验收改动/提交；若出现其他未知改动则停止。
- 禁止 Git 写操作；禁止 lint/typecheck/Vitest/Playwright/build/Docker/启停服务/网络/子 agent，不碰 `:3000`。

## 2. 只读输入白名单

- `package.json`、`tsconfig.json`、`vitest.config.ts`、`playwright.config.ts`
- `src/app/not-found.tsx`
- `src/app/global-error.tsx`
- `src/app/(dashboard)/error.tsx`
- `src/app/layout.tsx`、`src/app/(dashboard)/layout.tsx`
- `src/components/ui/button.tsx`、`src/lib/utils.ts`
- `src/__tests__/components/top-navbar.test.tsx`
- `src/__tests__/tasks/services-i18n.test.tsx`
- `e2e/helpers/auth.ts`
- `messages/en.json`、`zh.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json`（包含 F-GLOBAL-1 已改 key，不得回退）

不可读完整评审文档、其他 task 目录/仓库/worktree。

## 3. 唯一写入白名单

- `src/app/not-found.tsx`
- `src/app/_components/not-found-recovery.tsx`（新建）
- `src/app/global-error.tsx`
- `src/app/(dashboard)/error.tsx`
- `messages/en.json`、`zh.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json`
- `src/__tests__/not-found-recovery.test.tsx`（新建）
- `src/__tests__/app-global-error.test.tsx`（新建）
- `src/__tests__/dashboard-error-boundary.test.tsx`（新建）
- `e2e/not-found.spec.ts`（新建）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-2.md`（新建）

## 4. D1：全局 404

- `not-found.tsx` 保持 async 服务端直出与居中亮色卡片，不把整页改为 client。
- 主 CTA 指向 `/codesets`（返回应用/代码集），次链接指向 `/`（营销首页）；保留 `data-testid="app-not-found"`，给动作稳定 testid。
- 新建最小 client `NotFoundRecovery`：`usePathname()` 显示当前 path；仅当 `document.referrer` 同源且 `history.length > 1` 时显示「返回上一页」，点击 `router.back()`。它是补充动作，不是唯一出口。
- path 匹配 `/templates*` 或 `/doc-templates*` 时，显示「旧模板页已搬到 `/diagram-sets`」和直达链接。实际 `/templates*` 已由 F-GLOBAL-1 308 根治，这个语境为直访旧目标/防御性恢复。
- 所有文案收入六语言 `common.errorBoundary.*`，不新增双语三元。移动 375px 动作至少 44px 且不溢出。
- unit 覆盖 path、同源 referrer + history 条件、router.back、搬迁语境；e2e 真访 `/no-such-page`，验证 404/path/主次 href/console 无 hydration error。spec 不启动服务，需登录则复用 helper。

## 5. D2：global-error

- 红线：继续自含 `<html><body>`、inline styles、不依赖 Tailwind/next-intl/provider/共享组件。文件顶部写明自包含边界。除 React/Next 外不新增 import（实际不需 Next import）。
- props 真正消费 `reset`；主动作「重试」调 `reset()` 且 `autoFocus`，次动作「重新加载」调 `window.location.reload()`。`main role="alert"`。
- 中/英仍只靠 `navigator.language` 自判，增加 digest 说明和「复制」。优先 `navigator.clipboard.writeText`，失败时用自包含的 `document.execCommand('copy')` 降级，不渲染 stack。
- 绝对不读/写/清除 localStorage/sessionStorage/indexedDB/cookie。`console.error('[global-error]', error)` 保留且每个 error 不循环记录。
- unit 在无 provider 环境验证双动作、reset/reload、role/focus、digest 有无与复制、localStorage 零读写。

## 6. D3：Dashboard error

- 保留 client boundary、next-intl、亮色卡片、`console.error('[dashboard-error]', error)` 和现有 testid。
- `main role="alert"`；用 `useRef` + mount effect 一次性聚焦重试键，不用可能在重渲染反复抢焦的逻辑。
- 保留 `reset()` 主动作，加 `Link href="/codesets"` 作为确定性错误的逃生口。
- digest 增加 `common.errorBoundary.digestHint` 说明，六语言对称。v1 不引入 Sentry/新 SDK。
- unit 覆盖 role、一次 focus、reset、`/codesets` 逃生链、digest 说明和 i18n provider。

## 7. 完成标准

- 六个 JSON 必须保持合法，新 key 集合对称；不整份重排，不回退 F-GLOBAL-1 `moduleDisabled.*`/`paradigms.moduleLabel`。
- 不改 next.config、module-disabled、middleware、package/lockfile 或任何业务页。
- 完成后仅用只读 `git status --short` 和白名单 `git diff` 自查，不运行门禁/服务。
- 写 `reports/foundation-global-2.md`：华文列出 D1/D2/D3 契约、文件/key/测试、未运行验证、需 Codex 特别 review 的边界。
- 最终只报完成状态、写入文件、报告路径、越界/阻塞。
