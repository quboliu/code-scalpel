# F-GLOBAL-2 / D1 实施报告（全局 404）

## 契约落实

1. `src/app/not-found.tsx` 保持 `async` 服务端组件、亮色居中卡片、`data-testid="app-not-found"`，继续 `getTranslations('common.errorBoundary')`。
2. 主 CTA：`Link href="/codesets"`、`data-testid="app-not-found-codesets"`、key `backToCodesets`；次链接：`Link href="/"`、`data-testid="app-not-found-home"`、既有 key `backHome`。
3. 两个动作 `min-h-11`，移动端 `flex-col` 堆叠 + `w-full`（不横向溢出），`sm:` 起并排 `sm:w-auto`。
4. 新增最小 client 组件 `NotFoundRecovery`（`src/app/_components/not-found-recovery.tsx`）：
   - `usePathname()` 显示当前路径，testid `app-not-found-path`；
   - `goBack`（testid `app-not-found-back`，点击 `router.back()`）仅在 `document.referrer` 非空、`new URL()` 可解析、与 `window.location.origin` 同源且 `window.history.length > 1` 时于 `useEffect` 内显示（避免 hydration 分叉），异常隐藏；
   - 仅 `/templates`、`/templates/*`、`/doc-templates`、`/doc-templates/*` 显示 `templatesMoved` 与 `Link href="/diagram-sets"`（key `templatesMovedLink`），testid `app-not-found-moved` / `app-not-found-moved-link`；前缀匹配按 `=== prefix || startsWith(prefix + '/')`，`/templatesx` 不误匹配；
   - 返回键和搬迁链接同样使用 `inline-flex min-h-11 items-center`，保证移动端 44px 触控高度；
   - 全部文案经 `useTranslations('common.errorBoundary')`，无硬编码。
5. 单元测试 `src/__tests__/not-found-recovery.test.tsx` 用 `NextIntlClientProvider` + 最小 inline messages，不读六语言 JSON；覆盖：path 显示、同源+history 双条件、跨域/短 history/空 referrer 隐藏、点击 `router.back()`、`/templates` 与 `/doc-templates/*` 两种旧路径、`/templatesx` 等反例；断言使用本项目原生 Chai API，并固定两个恢复动作的 `min-h-11` 类。
6. e2e `e2e/not-found.spec.ts` 真访 `/no-such-page`，断言 HTTP 404、path、`/codesets` 与 `/` 两个 href；收集 console/pageerror 后 fail-closed 断言无 hydration mismatch（且无未捕获 pageerror）；spec 不启服务。
7. 本报告仅列契约、写入文件、未运行验证与 Codex 待核项。

## 写入文件

- `src/app/not-found.tsx`（改）
- `src/app/_components/not-found-recovery.tsx`（新）
- `src/__tests__/not-found-recovery.test.tsx`（新）
- `e2e/not-found.spec.ts`（新）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-2-d1.md`（新）

## 未运行的验证（packet 护栏禁止执行）

- Codex 首次实跑 unit 得到 13 项中 1 过、12 败，失败均来自本项目未配置的 jest-dom matcher；已改成原生 Chai 断言，尚待复跑。
- 尚未运行 Playwright e2e、lint、typecheck、build。
- `min-h-11` 依赖 Tailwind 3.4+ 的 spacing min-height 尺度，未实际构建确认。

## Codex 待核项

- `common.errorBoundary` 新增 key（`backToCodesets`、`goBack`、`templatesMoved`、`templatesMovedLink`）已在 Global-2 收尾时落入六语言 JSON，并通过 15-key 对称审计。
- e2e 的 hydration 正则与 `pageErrors` 空断言属 fail-closed 加严，如误伤可调整。
- 单元测试通过 `Object.defineProperty` 覆写 `document.referrer` 与 `window.history.length`，依赖 jsdom 行为，需在 vitest 实跑确认。
