# T7-F / P10 Cards 图谱：最后一条 fake-timer 测试返修（同 session）

Codex 已独立复跑 prompt-75 后的同一组定向回归：**6 个文件、42 个测试，41 通过、仅 1 失败**。产品深链竞态、Cards parity/navigation history、其余 reduced-motion 测试均已通过。

失败唯一位置：

```text
graph-cards-uiux.test.tsx > #9 > container 聚焦收尾延迟随偏好即时化（380ms ↔ 0ms）
expected setCenter(... duration: 0), Number of calls: 0
```

当前用例在 `vi.useFakeTimers()` 后只在 `beforeEach` 赋 `window.requestAnimationFrame`。`ContainerFocusFitView` 调用的是全局 `requestAnimationFrame`，本测试的 fake timer 没有可靠接管该全局函数，所以 rAF tick 未触发。生产实现没有问题，修复仅限测试环境。

## 唯一目标

在该 fake-timer 用例中用明确、可恢复的全局桩让**全局** `requestAnimationFrame`/`cancelAnimationFrame` 委派给当前 fake `setTimeout`/`clearTimeout`，从而：

- reduced-motion 开启：rAF tick 后 `setCenter(...duration:0)`，0ms `onDone` 在覆盖窗口内完成；
- 关闭：`setCenter(...duration:360)`，`onDone` 仍严格在 380ms 前不触发、到点触发；
- 不更改任何产品代码、时长、hook 或其他断言；不把测试改成 sleep/真实 timer。

优先用 Vitest 可恢复的 global stub（例如在 `vi.useFakeTimers()` 后用 `vi.stubGlobal`，并依赖既有 afterEach `vi.unstubAllGlobals()` 与 finally `vi.useRealTimers()`），但请先审阅当前测试上下文，选出最小正确改法。须保持 TypeScript 类型正确。

## 写域和纪律

只允许：

- `src/__tests__/codesets/graph-cards-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7f-graph-cards.md`
- 本 prompt（Codex 预置，不必改）和已有 T7-F 文档。

不可修改产品代码、其他测试、messages/API/配置/main；精确 `apply_patch`；不 Git 写；只允许 `git diff --check`、`git status --short`；不运行任何测试/typecheck/lint/build/服务/浏览器/Docker/网络，不触碰 `:3000`，不使用 subagent。

报告必须如实补充：Codex prompt-75 后复跑得到 42 tests / 1 failure，该失败仅为 global rAF test harness；本轮未自行验证，留待 Codex。结束时输出 exact Kimi session UUID（`session_0f84b6bc-0af5-4344-b6a6-863e42bb37b2`），不提交、不 push、不开始 T7-G。
