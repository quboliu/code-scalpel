# F-GLOBAL-2 / D3 机械实施 packet（Kimi K3）

只实现 Dashboard error；一个生产文件、一个测试、一个报告。

## 护栏

- worktree/branch/HEAD 与 D1/D2 相同：`code-scalpel-wt-uiux-foundation-global` / `feat/202607192147-kimi-uiux-foundation-global` / `c4bf06d9f536d460df58c3485596a469eee11790`。
- status 允许已有 D1/D2 产物、packet 与 `node_modules` symlink，不得改它们。
- 只读：本 packet、`src/app/(dashboard)/error.tsx`。
- 只写：`src/app/(dashboard)/error.tsx`、`src/__tests__/dashboard-error-boundary.test.tsx`、`agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-2-d3.md`。
- 禁止 Git 写操作、验证命令、网络/Docker/服务、读其他文件。

## 固定契约

- 保留 client boundary、next-intl、亮色卡片、`console.error('[dashboard-error]', error)`、`data-testid="dashboard-route-error"` 和 retry testid。
- 新增 `Link` 与 `useRef`；`main role="alert"`。
- retry ref 在 mount-only `useEffect([])` 聚焦一次；不能在重渲染重复抢焦。按钮点击继续 `reset()`，改为 `min-h-11`。
- 新增 `Link href="/codesets"`、`data-testid="dashboard-route-error-codesets"`、key `backToCodesets`，同样 `min-h-11`，作为确定性逃生口。
- 有 digest 时，在既有 `digest` 下增加 key `digestHint` 说明；无 digest 时两者都不出现。
- 不编辑六语言 JSON；下一微批统一补 key。

## 测试固定契约

- 新建测试，以 `NextIntlClientProvider` 最小 inline messages 注入 `routeTitle`、`routeDescription`、`digest`、`digestHint`、`retry`、`backToCodesets`。
- 仅原生 Chai/Vitest matcher，禁用 jest-dom matcher。
- 覆盖：role alert；retry mount 后聚焦；spy `HTMLElement.prototype.focus` 后 rerender 同一实例仍只调用一次；click reset；`/codesets` href；digest/hint 同现同隐；zh inline messages；`[dashboard-error]` 相同 error rerender只记一次。
- 测试不得依赖真实六语言 JSON。

报告诚实列出未补 i18n key 与未运行验证。读取现有文件后立即落盘，不复述、不扩展。
