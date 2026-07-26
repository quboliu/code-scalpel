# F-GLOBAL-2 / D2 实施报告（根级 global-error）

## 契约落实

- 根级边界继续自带 `<html><body>`，只使用 inline style；除 React hooks 外不引入依赖，也不触碰浏览器存储。
- `main role="alert"`；主动作自动聚焦并调用 `reset()`，次动作经同文件可测 seam 最终调用 `window.location.reload()`，两个动作至少 44px 高。
- 文案仅按 `navigator.language` 自判中/英；有 digest 时才显示摘要、说明和复制动作，不渲染 stack。
- 复制优先 Clipboard API，缺失或失败时回退隐藏 textarea + `execCommand('copy')`，并在 `finally` 移除临时节点。
- `[global-error]` 日志按 error 对象变化记录，相同 error 重渲染不重复记录。

## 写入文件

- `src/app/global-error.tsx`
- `src/__tests__/app-global-error.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-2-d2.md`

## 实施来源与验证状态

- Kimi K3 已完成该微批的完整实现与测试方案推演，但 harness 在首次写入前持续空转；Codex 精确中止后按其已展开方案落盘。
- Codex 实跑 unit 10/10 全绿；首次 typecheck 检出测试回调参数隐式 `any`，补上 `unknown[]` 后 typecheck 与两文件 lint 全绿。尚未运行 build。

## Codex 待核项

- RTL 在普通容器渲染 `<html>/<body>` 时可能产生 React nesting warning；测试只过滤首参数为 `[global-error]` 的业务日志。
- autoFocus、Clipboard/execCommand 回退、不可配置 `window.location.reload` 的 seam 与 storage 零访问均已由 unit 实测覆盖。
