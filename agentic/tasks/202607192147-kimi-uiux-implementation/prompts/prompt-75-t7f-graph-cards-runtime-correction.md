# T7-F / P10 Cards 图谱：运行验证失败返修（同 session，必须完成）

`prompt-74` 后的源码审计通过，但 Codex 运行了以下针对性回归，得到 **8 个失败**。必须根治；这是 T7-F 收束的最后一轮，不是新任务。不要开始 T7-G。

执行命令（你不得重跑）：

```sh
npx vitest run src/__tests__/codesets/graph-cards-uiux.test.tsx src/__tests__/codesets/ua-cards-desktop-layout-parity.test.tsx src/__tests__/codesets/ua-cards-theme-engine.test.ts src/__tests__/codesets/ua-cards-navigation-history.test.ts src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/lib/use-reduced-motion.test.tsx
```

## 问题 A：#10 存在真实 router 异步传播竞态（产品根因，必须修）

现象：`ua-cards-navigation-history` 两条和 `ua-cards-parity-smoke` 一条失败。用户选中结构 node 后，state→URL effect 已 `router.replace` 并把 `deepLinkUrlNodeRef` 设为新 node；若 Next 尚未把 replace 后的 URL 反映到 `useSearchParams`，一次后续重渲染仍看见旧的无 node query，URL→state effect 将其误判为浏览器回退、调用 `clearSelection()`，把刚选中节点清掉。

这是真实生产竞态，不能只把现有测试 mock 改成同步更新 URL 来掩盖。

在 `useCardsNavigation.ts` 根治：

- 给 state→URL 主动写入建立一个明确的「等待 router URL 传播」账本，记住 **预计 node 值** 和 **写入前 URL 的 node 值**。
- URL→state 若仍观察到“正是写入前的旧值”，须把它当作 stale URL、保留刚刚的 selection，不能清除或重复 replace；当观察到预计值时消费等待状态；观察到不同的真实外部值时仍必须走既有 URL→state 恢复/清除路径。
- 保持此前 #10 契约：初始 URL 恢复、无效 node 静默、`router.replace(...,{scroll:false})`、query 保留、清除 selection 删除 node、浏览器前进/后退响应、无循环、knowledge/domain 临时 selection 不编码。
- 不得用延时、setTimeout、忽略所有 URL 变化、产品 try/catch 或测试专用分支规避。
- 在 `graph-cards-uiux.test.tsx` 增加回归：用户选中后先保持旧 `searchParams` 并强制 rerender，断言 selection 不丢失/不二次 replace；随后把 replace URL 应用到 `navState.search` 并 rerender，断言稳定无循环。这个测试必须直接钉住竞态。

## 问题 B：#9 新测试隔离/桩实现错误（测试根因，必须修）

`graph-cards-uiux.test.tsx` 的 5 项失败不是生产 reduced-motion 逻辑本身，具体为：

1. `flowMock.fitView/setCenter` 调用没有在每个用例前清空，前一用例的 duration=0 污染「偏好关闭」和 Knowledge 断言。每个用例都要清空调用历史，但保留需要的默认实现。
2. `stubMatchMedia` 以无参数调用所有 listener；`useCardsIsMobile` 的 listener 读取 `event.matches`，运行时切换导致 `Cannot read properties of undefined (reading 'matches')`。按 query 为 listener 提供含正确 `matches`/`media` 的 change event；非 reduced-motion query 仍为 false。
3. “初始开启时 Knowledge animated edge”把 `edges` 数组误当函数调用（`flowEdges()[0]`）。修为数组索引。
4. fake timer 的 Container onDone 断言要与 0ms schedule 的实际时序一致；修测试，不改产品 380↔0 语义。

保持测试真实：不 mock `useReducedMotion`；仍用可动态触发的 matchMedia 与真实 `useSyncExternalStore` 路径断言 duration/animated。

## 写域

仅允许：

- `src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts`
- `src/__tests__/codesets/graph-cards-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7f-graph-cards.md`
- 本 prompt（Codex 已预置，不必改）和首轮/返修轮既有 T7-F 授权文件。

不得改 `ua-cards-navigation-history.test.ts` 与 `ua-cards-parity-smoke.test.tsx` 的原有断言；它们的失败应由产品时序根因修复消失。不得改其它页面、messages、API、配置、main。

## 过程与交付

- 精确 `apply_patch` 编辑；不可 Git 写；只允许 `git diff --check`、`git status --short` 只读检查。
- 不运行 Vitest/typecheck/lint/build/服务/浏览器/Docker/网络，不触碰 `:3000`，不使用 subagent。
- 报告必须追加本轮真实运行失败（6 个文件、41 测试、8 失败）和每项根因/修复，不得宣称首轮或 prompt-74 后的验证已通过；清楚说明最终验证仍由 Codex 重跑。
- 结束时只输出：生产竞态如何根治、测试四项如何修复、回归覆盖、diff/status、未运行验证与 exact session id；不提交、不 push。
