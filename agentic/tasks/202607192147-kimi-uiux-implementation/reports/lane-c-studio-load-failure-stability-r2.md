# Studio D6 回归测试稳定性修复（lane C / r2）

## 目标与边界

根治 `src/__tests__/studio/loadFailureNoOverwrite.test.tsx` 在 Vitest 默认 5 秒预算内的抖动；保留 D6 的安全不变量：`getContent` 失败后，用户真实编辑输入不能抵达 `saveContent`；加载成功后，800ms 自动保存仍必须发生。

本批只修改该回归测试及任务记录；不改 Studio 产品源码、不改 T9 页面、不改 `main`、Docker、服务或端口。

## 复现与根因证据

原测试在用例函数内部动态 `import(StudioShell)`，随后挂载真实 CodeMirror，最后用真实 `setTimeout(1200)` 跨过生产 800ms autosave 窗口。单文件压力运行已实际复现：负向用例在 5007ms 超时；随后另一次在 5096ms 超时。它不是断言失败，也不是 `saveContent` 安全闸门失效。

根因有两层，且缺一不可：

1. 动态导入把 StudioShell / CodeMirror 的首次编译与初始化记入每个 `it` 的 5 秒预算；并发 worker 的 CPU 调度会放大该冷启动尾延迟。
2. 用真实 1200ms 等待来验证一个固定 800ms 的定时器，把 CI 机器负载引入用例结果；即使产品正确，预算也只剩约 3.8 秒给渲染和初始化。

## 根治设计

- 用静态 `StudioShell` import 替换两个 `it` 内的动态 import。Vitest 会在静态 import 前提升 `vi.mock`，所以原有 store/navigation mock 边界不变；冷启动只发生一次，且不会再伪装为单一行为用例超时。
- 在用户编辑之前启用局部 fake timer，再精确推进 **800ms**。这没有缩短或跳过 autosave 路径：若 D6 安全闸门退化，生产中的同一个 `setTimeout(..., 800)` 会在测试里完整触发；成功路径同样必须调用一次 `saveContent`。
- 每个用例显式 `cleanup()`、`clearAllTimers()`、`useRealTimers()`，不向同 worker 的其它 Studio 测试泄漏挂载状态或时钟。

## 验收标准

1. 负向路径推进完整 autosave 窗口后，`saveContent` 仍为 0 次。
2. 成功路径推进同一窗口后，`saveContent` 恰为 1 次。
3. 定向压力循环、相关 Studio 测试、typecheck、diff check 与可行的完整 gate 均通过；不使用 `--no-verify`、`skip`、增大 timeout 或 sleep workaround。

## 风险

fake timer 仅在内容已加载/失败错误态已经可见之后启用，避免干扰 React Query 的初始异步加载；并在 `afterEach` 还原。测试仍使用真实 StudioShell 与真实 CodeMirror `EditorView.dispatch`，没有以浅层 mock 替代用户输入链路。
