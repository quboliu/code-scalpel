# F-GLOBAL-2 / D1 机械实施 packet（Kimi K3）

本 session 只实现全局 404。不要讨论 D2/D3，不读六语言大 JSON，不做方案推演。

## 护栏

- 唯一目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-global`
- 唯一分支：`feat/202607192147-kimi-uiux-foundation-global`
- 开始仅执行 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD`；HEAD 应为 `c4bf06d9f536d460df58c3485596a469eee11790`，status 只允许出现本 packet 这个预置未跟踪文件，除此之外必须停止。
- 禁止 Git 写操作、测试、lint、typecheck、build、Docker、网络、服务、子 agent。

## 只读白名单

- 本 packet
- `src/app/not-found.tsx`
- `src/app/layout.tsx`
- `src/__tests__/components/top-navbar.test.tsx`
- `e2e/not-found.spec.ts`（若不存在，直接新建，不探查其他 e2e）
- `playwright.config.ts`

## 唯一写入白名单

- `src/app/not-found.tsx`
- `src/app/_components/not-found-recovery.tsx`
- `src/__tests__/not-found-recovery.test.tsx`
- `e2e/not-found.spec.ts`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-2-d1.md`

## 立即落盘的固定契约

1. `not-found.tsx` 保持 `async` 服务端组件、亮色居中卡片与 `data-testid="app-not-found"`；继续使用 `getTranslations('common.errorBoundary')`。
2. 主 CTA 是 `Link href="/codesets"`、`data-testid="app-not-found-codesets"`、文案 key `backToCodesets`；次链接是 `Link href="/"`、`data-testid="app-not-found-home"`、既有 key `backHome`。
3. 两个动作移动端 `min-h-11`、堆叠且不横向溢出；桌面可并排。
4. 新建最小 client `NotFoundRecovery`：
   - `usePathname()` 显示 `currentPath`，testid `app-not-found-path`；
   - 仅当 `document.referrer` 非空、可解析、与 `window.location.origin` 同源，且 `window.history.length > 1` 时显示按钮 `goBack`，testid `app-not-found-back`，点击 `router.back()`；异常时隐藏；
   - 仅对 `/templates`、`/templates/*`、`/doc-templates`、`/doc-templates/*` 显示 `templatesMoved` 与 `Link href="/diagram-sets"`（key `templatesMovedLink`），testid 分别为 `app-not-found-moved`、`app-not-found-moved-link`；不得误匹配 `/templatesx`；
   - 使用 `useTranslations('common.errorBoundary')`，不得硬编码双语。
5. unit 使用 `NextIntlClientProvider` 的最小 inline messages，不依赖尚未实施的六语言 JSON；覆盖 path、同源+history 双条件、跨域/短 history 隐藏、点击 `router.back()`、两种旧路径与误匹配反例。
6. e2e 真访 `/no-such-page`，断言 HTTP 404、path、两个主次 href，并收集 console/pageerror 后 fail-closed 断言无 hydration mismatch；spec 自己不启服务。
7. 报告只列契约、写入文件、未运行验证与 Codex 待核项。

环境护栏后，下一动作必须直接写 `src/app/not-found.tsx`；禁止再次复述或扩展上述设计。完成后仅以 `git status --short`、上述白名单的 `git diff --check`/`git diff` 自查并简报。
