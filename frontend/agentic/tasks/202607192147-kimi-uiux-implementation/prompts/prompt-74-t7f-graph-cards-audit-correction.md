# T7-F / P10 Cards 图谱：Codex 审计返修（同 session，必须完成）

你刚完成的 T7-F 首轮实现**未通过 Codex 终审**。这是收束返修，不是新任务；只处理下列已由源码证实的问题，再更新现有 T7-F 报告。不要开始 T7-G 或任何其他页面任务。

## 已确认问题（不可辩论的审计事实）

1. `src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts` 当前在约第 183 与 211 行存在**两个同名 `const onNodeClick`**，前一段还未闭合便重复声明。此为实际 TypeScript/语法错误，首轮静态自查遗漏。
2. 首轮 `useCardsReducedMotion` 在渲染期给 `window.matchMedia` 赋值。这是全局副作用和调用点 workaround，不符合「根因解」：共享 `src/lib/use-reduced-motion.ts` 才是所有调用方的缺口所在。
3. 首轮从 `next/dist/shared/lib/app-router-context.shared-runtime` 导入 `AppRouterContext`。这是不稳定的 Next 内部路径；产品代码必须只使用公开的 `next/navigation` API。既有裸 render 测试应由测试 mock 适配，不能倒逼产品引入私有上下文。

## 唯一目标与验收标准

### A. 还原并保留唯一的 onNodeClick

- 精确保留**一份**首轮前已有的完整 `onNodeClick` 行为（container、portal、layer/package/file/symbol、最终 selectedNodeId toggle），无重复声明、无行为丢失。
- 不借机重写无关导航逻辑。

### B. 在共享 reduced-motion hook 根治无 matchMedia 环境

唯一允许新增生产写域：

- `src/lib/use-reduced-motion.ts`

要求：

- `window` 不存在或 `window.matchMedia` 不存在时，`useReducedMotion()` 必须稳定返回 `false`，订阅为 no-op；不得抛错。
- 真实浏览器的 query、现代/旧式 listener 订阅、SSR snapshot 与运行时 true↔false 更新语义必须保持。
- 不得在任何渲染/订阅/测试路径给 `window.matchMedia` 或任何全局浏览器 API 赋值；不造假的全局 MediaQueryList。
- 删除 `useCardsReducedMotion` 的 export 和实现；Cards GraphView、Canvas、Knowledge Canvas 改为直接从 `@/lib/use-reduced-motion` 导入并使用 `useReducedMotion`。
- 首轮 #9 的时长/animated edge 契约均必须保留。

### C. 深链改用公开 Next API，并由测试提供 router

- `useCardsNavigation.ts` 仅从公开 `next/navigation` 导入并调用 `useRouter`、`useSearchParams`、`usePathname`；删除 `AppRouterContext`、`useContext` 及全部 `next/dist/**` import。
- 生产路径必须在实际 App Router 中以 `router.replace(url, { scroll: false })` 双向同步，首轮 #10 的有效 node 恢复、无效 node 静默、参数保留、无循环、浏览器 URL 变化、非 structural 临时 selection 不编码等契约不能回退。
- 别以产品层 `try/catch useRouter`、私有 context、router null no-op 或运行期全局 patch 规避测试；测试环境用明确的 `vi.mock('next/navigation', ...)` 提供 router。
- 请只修改以下必要测试以适配公开 router：
  - `src/__tests__/codesets/graph-cards-uiux.test.tsx`
  - `src/__tests__/codesets/ua-cards-navigation-history.test.ts`
  - `src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`
- 新测试删除所有 `AppRouterContext`/`AppRouterInstance` import/provider，改用可控的公开 `useRouter` mock，并继续断言真实 `replace` 调用及 `{ scroll: false }`。
- 既有 navigation history 与 parity smoke 测试的 mock 应仅提供本用例需要的稳定无 node URL/router；不得弱化其原有行为断言。

## 严格写域（其余一律不动）

可改动：

- `src/lib/use-reduced-motion.ts`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphCanvas.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeGraphCanvas.tsx`
- `src/__tests__/codesets/graph-cards-uiux.test.tsx`
- `src/__tests__/codesets/ua-cards-navigation-history.test.ts`
- `src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7f-graph-cards.md`
- 本 prompt（仅允许由 Codex 预置，不必改）及首轮已有的 T7-F 白名单文件。

保持不动：messages、路由 dispatcher、CSS、API/配置/锁文件、其它页面、main、其他 worktree。

## 过程纪律

- 只用精确 `apply_patch` 编辑；不使用 Node/Python/脚本批量改写；不可执行任何 Git 写操作（add/commit/reset/checkout/merge/rebase/push/fetch）。只允许 `git diff --check`、`git status --short` 只读检查。
- 不运行 Vitest/typecheck/lint/build/服务/Docker/浏览器/网络，不触碰端口 `:3000`，不使用 subagent。
- 完成后重写既有 T7-F 报告：如实记录首轮三项审计缺口、此次根因修复、扩展写域、你实际执行的只读检查与未执行的验证；不得继续声称首轮「静态检查通过」或把内部 context/global stub 描述为可接受设计。
- 不提交、不 push。最终只输出：改动文件、三项问题各自如何根治、保留的 #4/#6/#9/#10 契约、`git diff --check`/status 结果、未运行验证清单与 session id。
