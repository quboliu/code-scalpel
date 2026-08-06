# 设计方案

## 最终方案

- 在 `CardsMobileDashboardShell` 中引入 `useEffect`。
- 当 `drawerOpen` 为 false 时不做任何副作用。
- 当 `drawerOpen` 为 true：
  - 注册 `keydown` 监听。
  - Escape 时 `preventDefault` 并调用 `onDrawerOpenChange(false)`。
  - 记录当前 `document.body.style.overflow`。
  - 设置 `document.body.style.overflow = 'hidden'`。
  - cleanup 时移除监听并恢复原始 overflow。

## 兼容性

- 只影响移动端 shell。
- 桌面 CardsDashboardShell 不走该组件，不受影响。
- 若 drawer 因按钮或 backdrop 关闭，React effect cleanup 同样恢复 body overflow。

## 验证方案

- `npx tsc --noEmit`
- `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`
- `npm run build`
- 部署到 3000。
- `frontend-verify` 用移动端 viewport 打开 drawer，检查 body overflow，按 Escape 后检查 drawer 关闭和 overflow 恢复。
