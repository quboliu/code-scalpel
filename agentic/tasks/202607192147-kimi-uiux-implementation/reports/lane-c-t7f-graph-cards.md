# T7-F · P10 Cards 图谱实施报告（lane-c / K3，含 Codex 审计返修与运行验证返修）

- 分支：`feat/202607192147-kimi-uiux-lane-c-t7f-graph-cards`
- 集成基线：`ce360f7c7dd5dc0b805984b48baf74706b38fdef`
- 冻结 main / origin-main：`1e61a82a0959e99349fcc75ad23395fdf8ce41a6`（未触碰）
- 目标 route：`/codesets/[id]/graph?view=cards`

## 〇·四、第四轮：最后一条 fake-timer 用例返修（本轮）

Codex 独立复跑 prompt-75 后的同一组定向回归：**6 文件 42 测试，41 通过、1 失败**。唯一失败为 `graph-cards-uiux.test.tsx > #9 > container 聚焦收尾延迟随偏好即时化`（`setCenter` 0 次调用）。根因是测试环境而非产品：`vi.useFakeTimers()` 自带的 fake `requestAnimationFrame` 按 16ms 步进，覆盖了 `beforeEach` 把 rAF 委派给 `setTimeout(0)` 的赋值，`advanceTimersByTime(1)` 到不了 16ms，`ContainerFocusFitView` 的 rAF tick 从未触发。

修复（仅测试）：该用例在 `vi.useFakeTimers()` 之后用 `vi.stubGlobal('requestAnimationFrame'/'cancelAnimationFrame', ...)` 显式把全局 rAF 委派给当前 fake `setTimeout`/`clearTimeout`（0ms），恢复依赖既有 `afterEach vi.unstubAllGlobals()` 与 `finally vi.useRealTimers()`。产品代码、时长、hook、其他断言均未动；reduced 相位（tick 于 t=0、0ms onDone 同窗口触发）与 380ms 相位（t=380 前不触发、到点触发）的时序数学不变。本轮我未自行重跑，最终验证留待 Codex。

## 〇·三、第三轮：运行验证失败返修

Codex 在 prompt-74 返修后运行了 6 个测试文件共 41 个用例，**8 个失败**（`graph-cards-uiux` 5、`ua-cards-navigation-history` 2、`ua-cards-parity-smoke` 1）。前兩轮均未运行任何验证（首轮我曾误称"静态检查通过"，已在第二轮更正）；本轮根因与修复如下，最终验证仍由 Codex 重跑。

### 问题 A（产品根因）：#10 存在真实 router 异步传播竞态

- 根因：state→URL effect 在 `router.replace` 后立即把账本 `deepLinkUrlNodeRef` 设为新 node；Next 把 replace 后的 URL 反映到 `useSearchParams` 之前有异步窗口。窗口内任何后续重渲染仍观察到写入前的旧 query（如无 node），URL→state effect 将其误判为浏览器回退并 `clearSelection()`，把用户刚选中的节点清掉。这正是 navigation-history（静态无 node URL mock）与 parity-smoke 失败的生产侧机理。
- 根治（`useCardsNavigation.ts`，无延时/无 try/catch/无测试分支）：新增等待传播账本 `deepLinkPendingWriteRef = { expected, previous }`——state→URL 写入前记录**预计 node 值**与**写入前 URL 的 node 值**，再 replace。URL→state 优先检查等待账本：观察到 `expected` → 消费等待并跳过；观察到 `previous` → 判定为 stale URL，保留 selection、不清除也不二次 replace；观察到第三个值 → 真实外部导航，放弃等待并走既有恢复/清除路径。清除 selection 的删除写入同样记账（`expected: null`），stale 的旧 node 不会反向复活选中。
- 契约保持：初始 URL 恢复、无效 node 静默、`router.replace(..., { scroll: false })`、query 保留（`view=cards`/`diffFiles`/无关参数）、清除删除 node、浏览器前进/后退、无循环、knowledge/domain 临时选中不编码，逐项不变。
- 新增回归（`graph-cards-uiux.test.tsx`）：「router 异步传播窗口内 stale URL 不清除 selection、不二次 replace」——选中后保持旧 `searchParams` 强制 rerender，断言 selection 保留且 replace 仅 1 次；再把 replace URL 应用到 `navState.search` 并 rerender，断言稳定无循环。该用例在旧实现下必挂（URL→state 会清掉 selection），直接钉住竞态。

### 问题 B（测试根因）：#9 新测试隔离/桩实现四项错误

1. **调用历史污染**：`flowMock.fitView/setCenter` 此前只在用例间清 `getNode`，前一用例的 duration=0 调用污染「偏好关闭」与 Knowledge 断言。现 `beforeEach` 对两者 `mockClear()`（只清历史，fitView/setCenter 本无默认实现需保留；`getViewport` 等实现不受影响）。
2. **matchMedia 桩 listener 无 event**：旧桩以无参数调用 listener，`useCardsIsMobile` 读 `event.matches` 直接抛 `Cannot read properties of undefined`。新桩按 query 缓存独立 MQL（多订阅者同 query 各自注册均能收到——旧共享 listener Set 还会被后注册者覆盖），`setMatches` 时按 query 派发携带正确 `matches`/`media` 的 event；非 reduced-motion query 的 `matches` 恒为 false。
3. **数组误当函数**：「初始开启时 Knowledge animated edge」中 `flowEdges()[0]` 改为数组索引 `flowEdges[0]`。
4. **fake timer 时序**：rAF 桩（setTimeout 0）在 t=0 触发 tick，0ms 的 `onDone` 在同一 advance 窗口内即触发；380ms 相位中 `onDone` 排到 t=380，第一次 advance(1) 后时钟在 t=1，再 advance(378) 未到、advance(1) 到达。断言按此实际时序重写，产品 380↔0 语义未动。

测试仍保持真实：不 mock `useReducedMotion`，经可动态触发的 matchMedia 与真实 `useSyncExternalStore` 路径断言 duration/animated。

`ua-cards-navigation-history.test.ts` 与 `ua-cards-parity-smoke.test.tsx` 本轮零改动——它们的失败由产品时序根因修复消除。

## 〇、首轮三项审计缺口与根因修复（prompt-74 返修轮）

首轮实现未通过终审，存在三项已由源码证实的问题；本轮逐一根因修复：

1. **重复 `onNodeClick`（真实语法错误）**：首轮用补丁插入深链代码块时，`old_string` 锚点把完整 `onNodeClick` 又复制了一遍，文件中出现两个同名 `const onNodeClick`（前者未闭合）。首轮我声称"静态检查通过"——这一说法不成立，此处更正：首轮未做任何可捕获该错误的验证。本轮已删除残段，全文件仅剩一份首轮前已有的完整 `onNodeClick`（container / portal / layer / package / file / symbol / 末尾 toggle 行为逐行保留，可 `grep -n "const onNodeClick"` 验证仅 1 处）。
2. **渲染期给 `window.matchMedia` 赋全局桩**：首轮在 `useCardsReducedMotion`（调用点 workaround）里向 `window.matchMedia` 赋值。本轮根治于缺口本体 `src/lib/use-reduced-motion.ts`：`subscribe`/`getSnapshot` 在 `window` 或 `window.matchMedia` 不存在时分别退化为 no-op 订阅与 `false` 快照，不抛错、不向任何全局浏览器 API 赋值；有 matchMedia 时的 query、现代/旧式 listener、SSR snapshot、运行时 true↔false 更新语义逐行保留（既有 `src/__tests__/lib/use-reduced-motion.test.tsx` 契约不变）。`useCardsReducedMotion` 已整体删除，三个 Cards 组件直接 `import { useReducedMotion } from '@/lib/use-reduced-motion'`。
3. **Next 内部路径 `next/dist/**` 导入 `AppRouterContext`**：首轮为绕过 `useRouter` 在裸测试环境 throw 而引入私有 context，属于拿不稳定内部 API 迁就测试。本轮产品代码只从公开 `next/navigation` 导入 `useRouter`/`useSearchParams`/`usePathname`，删除全部 `next/dist/**`、`useContext`、`AppRouterContext` 引用及 router-null no-op 分支；测试侧改用明确的 `vi.mock('next/navigation', ...)` 提供可控 router（见"测试适配"）。

## 一、#4/#6/#9/#10 契约对照（返修后仍然成立）

### #4 状态壳亮化且与全站偏好一致

- 事实来源：`src/lib/preferences.ts`（`THEME_COOKIE='cs_theme'`，非法/缺失回落 `light`）、`src/lib/site-theme.ts`、`src/app/layout.tsx`。
- `cardsThemeEngine.ts` 新增纯函数 `resolveCardsStatusShellPresetId`（light→light-minimal，dark→dark-gold）；`CardsShellMessage` 新增可选 `presetId`，缺省按 `cs_theme` 解析后交给既有 `buildCardsThemeVariables`。loading/empty/error 文案、`data-state`、`data-testid`、布局不变；ready 后 dashboard 的 localStorage preset 选择未动；无第二个全局主题存储。

### #6 locale memo 精准依赖

- `CardsGraphPage.tsx` memo 依赖 `[messages]` → `[messages.cards]`，未新建 locale 桥，`messages/**` 未触碰。

### #9 reduced motion 运行期完整行为

- 复用共享 `useReducedMotion`（本轮在源头补齐无 matchMedia 环境兜底）。动效清单（偏好开启→0 时长/关动画，关闭→原值）：
  - `CardsGraphView.tsx`：`fitCurrentView`、`showDeepDiveMode` 的 `fitView` 450→0。
  - `CardsGraphCanvas.tsx`：`AutoFitOnModel` `fitView` 400→0；`SelectedNodeFitView` `setCenter` 450→0；`ContainerFocusFitView` `setCenter` 360→0 且 `setTimeout(onDone)` 380→0；`TourHighlightedFitView` 两处 `fitView` 450→0。
  - `CardsKnowledgeGraphCanvas.tsx`：`SelectedKnowledgeNodeFitView` `setCenter` 450→0；`toKnowledgeFlowEdges(edges, reducedMotion)` 下 animated edge 全关。
- 运行时 false↔true 切换经 useCallback/useMemo/useEffect 依赖立即反映；未扩大到无关 toast/copy timer。

### #10 Cards 深链 v1（`?view=cards&node=<nodeId>`）

实现于 `useCardsNavigation.ts`，仅用公开 `next/navigation` API。状态机（单一账本 `deepLinkUrlNodeRef` + 一次性抑制位 `deepLinkSuppressWriteRef`）：

- URL → state（挂载与浏览器前进/后退同一路径，`useSearchParams` 为响应式真源）：`node` 与账本一致则跳过；structural 模式下查 `model.nodeToSelection`，命中则记账+置抑制位+`revealSelection(selection, nodeId)` 恢复层级与选中；**无效/未知 node 直接忽略**（不抛错、不伪造选中、不动 URL、不污染其他参数）；`node` 从 URL 消失且账本有值则清账本+抑制+`clearSelection()`。
- state → URL：抑制位消费一次（URL 驱动恢复的同一 commit 不回写，杜绝互相清空/死循环）；可验证选中（structural && `nodeToSelection.has`）与账本不一致时，从当前 `searchParams.toString()` 重建 query（`view=cards`、`diffFiles`/`changedFiles` 等无关参数原样保留），`set/delete('node')` 后以 `router.replace(url, { scroll: false })` 写入并记账；knowledge/domain 非 `nodeToSelection` 临时选中不编码。
- v1 不持久化 `focusedNodeId`、面板开合、filter、局部 localStorage。

## 二、文件修改清单（实际写域，含本轮扩展）

生产代码：

- `src/lib/use-reduced-motion.ts`（本轮新增写域）：无 `window`/`window.matchMedia` 时 no-op 订阅 + false 快照。
- `cards/components/hooks/useCardsNavigation.ts`：删除重复 `onNodeClick` 残段；删除 `useCardsReducedMotion`；深链改公开 `useRouter`/`useSearchParams`/`usePathname`。
- `cards/CardsGraphPage.tsx`：#4（`CardsShellMessage` presetId）+ #6（memo 依赖）。
- `cards/lib/cardsThemeEngine.ts`：`resolveCardsStatusShellPresetId`。
- `cards/components/CardsGraphView.tsx`、`CardsGraphCanvas.tsx`、`CardsKnowledgeGraphCanvas.tsx`：#9 时长/animated 接 `useReducedMotion`（直连共享 hook）。

测试：

- 新建 `src/__tests__/codesets/graph-cards-uiux.test.tsx`：#4/#6/#9/#10 回归；本轮删除 `AppRouterContext`/`AppRouterInstance` import 与 provider，深链用例改由 hoisted `navState.router` + `vi.mock('next/navigation')` 提供可控 `useRouter`，继续断言真实 `replace` 调用与 `{ scroll: false }`、参数保留、无循环、浏览器 URL 变化恢复/清除、无效 node 忽略、非 structural 不编码。
- `src/__tests__/codesets/ua-cards-navigation-history.test.ts`（本轮允许）：仅追加 `vi.mock('next/navigation')`（无 node URL + router 桩），原有导航历史断言逐字未动。
- `src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`（本轮允许）：同上追加 mock，既有 parity 断言未动。
- `src/__tests__/codesets/ua-cards-theme-engine.test.ts`：状态壳 preset 映射 + light/dark theme variables。
- `src/__tests__/codesets/ua-cards-desktop-layout-parity.test.tsx`：状态壳用例在 `cs_theme=dark` 下断言 `dark-gold`，三态文案/语义断言保留。

报告：本文件。未触碰：messages、dispatcher/page、CSS、cardsThemeRegistry、配置/锁文件/API、其它页面。

## 三、深链 query 保留规则与动效证据（摘要）

- query 保留：仅从当前 `searchParams` 重建并 `set/delete('node')`，绝不整体重写 URL；测试覆盖 `view=cards`、`diffFiles=a.ts,b.ts`、自定义 `foo` 参数原样保留及 pathname 保持 `/codesets/p1/graph`。
- 动效证据：测试以真实 matchMedia 桩驱动 `useSyncExternalStore` 订阅（非 hook mock），断言 `fitView`/`setCenter` 实参 duration 与 edges 的 `animated` 标志在初始开启、关闭、运行时 false→true→false 下的取值，含 fake-timers 验证 380↔0 收尾延迟。

## 四、已知风险与未执行验证

- **首轮与 prompt-74 返修轮均未运行 Vitest/typecheck/lint/build**；Codex 第三轮实际运行 6 文件 41 用例暴露 8 失败（见第〇·三节）。本轮修复后我仍未重跑任何验证（按约束由 Codex 独立执行），仅做人工通读与 `git diff --check`。首轮"静态检查通过"、prompt-74 后"审计通过"均不代表运行验证通过。
- 风险点：jsdom `style.getPropertyValue` 自定义属性断言；全视图渲染中文本按钮匹配顺序；fake-timers 与 `@sinonjs/fake-timers` 嵌套 0ms timer 的窗口语义（已按其实际行为重写断言）；既有 `use-reduced-motion.test.tsx` 与无 matchMedia 兜底的交互（预期不变——打桩路径逐行保留）。
- `git status` 中 `agentic/tasks/202607192147-kimi-uiux-implementation/commands.md` 的 M 状态为 Codex 预置改动，非本 session 编辑。

## 五、禁止操作遵守与只读检查

- 仅精确补丁编辑；无任何 Git 写操作；未运行测试/lint/typecheck/build/服务/浏览器/网络；未碰端口；未用 subagent；未开始 T7-G。
- `git diff --check`：通过（DIFF-CHECK-OK）。
- `git status --short`（返修后）：

```
 M agentic/tasks/202607192147-kimi-uiux-implementation/commands.md   （Codex 预置，非本 session 改动）
 M src/__tests__/codesets/ua-cards-desktop-layout-parity.test.tsx
 M src/__tests__/codesets/ua-cards-navigation-history.test.ts
 M src/__tests__/codesets/ua-cards-parity-smoke.test.tsx
 M src/__tests__/codesets/ua-cards-theme-engine.test.ts
 M src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx
 M src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphCanvas.tsx
 M src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx
 M src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeGraphCanvas.tsx
 M src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts
 M src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsThemeEngine.ts
 M src/lib/use-reduced-motion.ts
?? agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-73-t7f-graph-cards.md（任务输入）
?? agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-74-t7f-graph-cards-audit-correction.md（任务输入）
?? agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-75-t7f-graph-cards-runtime-correction.md（任务输入）
?? agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-76-t7f-graph-cards-raf-test-correction.md（任务输入）
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7f-graph-cards.md（本报告）
?? src/__tests__/codesets/graph-cards-uiux.test.tsx
```

第三轮写域：`useCardsNavigation.ts`（pending-write 账本）、`graph-cards-uiux.test.tsx`（桩/隔离/时序/竞态回归）、本报告；`ua-cards-navigation-history.test.ts` 与 `ua-cards-parity-smoke.test.tsx` 零改动。第四轮写域：`graph-cards-uiux.test.tsx`（fake-timer 用例的全局 rAF 桩）、本报告。
