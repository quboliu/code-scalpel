# F-GLOBAL-2 / D2 机械实施 packet（Kimi K3）

本 session 只实现根级 `global-error`。禁止讨论 D1/D3、国际化 JSON 或其他页面。

## 护栏与范围

- 目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-global`
- 分支：`feat/202607192147-kimi-uiux-foundation-global`
- HEAD：`c4bf06d9f536d460df58c3485596a469eee11790`
- status 允许已有 D1 白名单产物、`node_modules` symlink、本 packet；不得改它们。
- 只读：本 packet、`src/app/global-error.tsx`。
- 只写：`src/app/global-error.tsx`、`src/__tests__/app-global-error.test.tsx`、`agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-2-d2.md`。
- 禁止 Git 写操作、测试/lint/typecheck/build、Docker、网络、服务、子 agent、读其他文件。

## 固定实现契约

1. `global-error.tsx` 顶部华文注释明确：它是根布局崩溃时的自包含最后防线；必须自带 `<html><body>`、只用 inline style、不依赖 Tailwind/next-intl/provider/共享组件，不触碰任何浏览器存储。
2. 除 React hooks 外不新增 import。保留 `'use client'` 与 `console.error('[global-error]', error)`；`useEffect([error])` 保证相同 error 重渲染不循环记录。
3. props 真正消费 `reset`。`main role="alert"` 并保留 `data-testid="global-route-error"`。
4. 主键 `data-testid="global-route-error-retry"`、`autoFocus`、点击 `reset()`；次键保留 `data-testid="global-route-error-reload"`、点击时最终调用 `window.location.reload()`。两个按钮 inline style 的 `minHeight` 至少 44。
5. 为解决本项目 jsdom 中 `window.location.reload` 不可配置、同时保留真实行为，在同文件导出可测对象：
   `export const globalErrorActions = { reload: () => window.location.reload() }`；组件点击调用 `globalErrorActions.reload()`。不得把该对象变成 prop，也不得依赖外部模块。
6. 中/英文案只按 `navigator.language.toLowerCase().startsWith('zh')` 自判，至少包含 title、description、retry、reload、digest label/hint、copy、copied。
7. 仅有 `error.digest` 时显示摘要、说明和 `data-testid="global-route-error-copy"`。复制优先 `navigator.clipboard?.writeText(digest)`；缺失或 reject 时创建隐藏 textarea、select、`document.execCommand('copy')`，`finally` 必须移除 textarea；仅复制成功显示 copied。绝不渲染 stack。
8. 绝不读写或清除 localStorage/sessionStorage/indexedDB/cookie。

## 固定测试契约

- 新建 `src/__tests__/app-global-error.test.tsx`，无 provider。
- 只用项目可用的原生 Chai/Vitest matcher；禁止 `toBeInTheDocument`、`toHaveTextContent`、`toHaveAttribute`、`toHaveFocus`。
- 覆盖：role alert；retry 初始聚焦且调 reset；以 `vi.spyOn(globalErrorActions, 'reload')` 验证 reload；digest 有/无；clipboard 成功；clipboard reject 后 execCommand fallback；zh/en 标签；同一 error rerender 只记一条 `[global-error]`；`Storage.prototype` 的 getItem/setItem/removeItem/clear/key 零调用。
- console 断言只过滤首参数为 `[global-error]` 的调用，避免 `<html>/<body>` 在 RTL 容器中的 React warning 干扰。
- 不直接 mock/重定义 `window.location`，已知其 descriptor 为 non-configurable。

报告只列契约、文件、未运行验证与 Codex 待核项。护栏后直接写三个白名单文件；不复述设计、不继续读取。完成仅简报。
