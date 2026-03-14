# 202603110950-dashboard-auth-deeplink-fix-20260311 修改说明

## 改了什么

- 在 `web/app/src/app/(dashboard)/layout.tsx` 中新增本地 `authResolved` 状态。
- 让 dashboard 仅在 `checkAuth()` 完成后，才根据 `isAuthenticated` 判断是否跳转 `/login`。

## 为什么这么改

- 原实现会在冷加载初始渲染时直接读取到 `isAuthenticated = false`，从而在 `checkAuth()` 还没返回前误重定向。
- 加一层“鉴权检查已完成”的门槛，就能消除这个竞态，同时不改变现有 token 和 API 设计。

## 改动了哪些文件

- `web/app/src/app/(dashboard)/layout.tsx`
- `docs/change/202603110950-dashboard-auth-deeplink-fix-20260311/01-requirements.md`
- `docs/change/202603110950-dashboard-auth-deeplink-fix-20260311/02-current-state.md`
- `docs/change/202603110950-dashboard-auth-deeplink-fix-20260311/03-design.md`
- `docs/change/202603110950-dashboard-auth-deeplink-fix-20260311/04-verification.md`
- `docs/change/202603110950-dashboard-auth-deeplink-fix-20260311/05-change-summary.md`
- `docs/change/202603110950-dashboard-auth-deeplink-fix-20260311/06-closure.md`

## 是否有配置变更/接口变更/数据变更

- 配置变更：无
- 接口变更：无
- 数据变更：无

## 是否需要回滚预案

- 需要，回滚前端 layout 鉴权门槛逻辑即可

## 已知限制

- 本次没有把 `authResolved` 提升为全局 store 语义，仅修复了 dashboard layout 的冷加载竞态
- 页面级验证依然依赖无头浏览器脚本，尚未沉淀成正式测试用例
