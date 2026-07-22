# T7-D 终审修正：动态 reduced-motion 必须同步到既有 G6 实例

你必须恢复同一 T7-D 任务并且只修复下述一个终审缺口；不要开始 T7-E，不要扩展任何其它 UI 改造。

## 已确认的源代码事实

当前 `ExplorerCanvas.tsx`：

- 初建 `new Graph({... animation: !reducedMotionRef.current ...})` 正确；
- `useReducedMotion()` 会响应运行时的 `matchMedia` 变化；
- 但 Graph 只在 `useEffect([])` 中创建，`reducedMotionRef.current = reducedMotion` 只改变 ref，**不会把新偏好同步到已存在的 G6 实例**；因此 DOM 的 `data-reduced-motion` 与实际 G6 动画行为会在运行时脱节。
- 本地 G6 类型事实：`node_modules/@antv/g6/lib/runtime/graph.d.ts` 声明 `Graph#setOptions(options: GraphOptions): void`；graph spec 支持 `animation?: boolean | AnimationEffectTiming`。

## 唯一验收目标

当用户在 Explorer 已打开时切换系统 `prefers-reduced-motion`：

1. 不销毁或重建 Graph；
2. 既有 G6 Graph 动画配置立刻与最新偏好同步（reduce => `animation: false`，默认 => `animation: true`）；
3. `data-reduced-motion` 与实际 Graph 选项一致；
4. 补充真实回归测试：驱动 `matchMedia` 订阅变更，断言同一 Graph mock 收到对应 `setOptions`，不只覆盖首建参数；
5. 保持原有两个初始偏好用例、所有 25 条既有测试和功能行为。

## 允许写入（严格白名单）

1. `src/app/(dashboard)/codesets/[id]/graph/explorer/components/ExplorerCanvas.tsx`
2. `src/__tests__/codesets/graph-explorer-uiux.test.tsx`
3. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7d-graph-explorer.md`（在原报告中加入本次修正、实际验证结果）
4. 本提示文件。

## 禁止

- 其它源码、messages、store、urlState、路由、配置、锁文件、共享组件一律不改；
- 不执行任何 git 写操作（add/commit/reset/rebase/checkout/push 等）；
- 不使用 subagent；不碰服务、端口、浏览器、Docker、网络、部署；
- 不开始 T7-E。

## 必须实跑并在报告记录

1. `npx vitest run src/__tests__/codesets/graph-explorer-logic.test.ts src/__tests__/codesets/graph-explorer-uiux.test.tsx`
2. `npm run typecheck`
3. 对允许源码与测试的定向 ESLint
4. `git diff --check` 与 `git status --short`

报告与最终摘要必须用华文（新加坡中文），说明变更文件、动态切换测试的证据与测试计数。完成后立即停止，等待 Codex 再审。
