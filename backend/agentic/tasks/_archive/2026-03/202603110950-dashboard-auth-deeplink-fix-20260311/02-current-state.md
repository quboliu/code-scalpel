# 202603110950-dashboard-auth-deeplink-fix-20260311 现状分析

## 当前功能实现位置

- dashboard 布局：`web/app/src/app/(dashboard)/layout.tsx`
- 登录态存储：`web/app/src/stores/useAuthStore.ts`

## 关键代码路径

- layout 挂载后立即调用 `checkAuth()`
- 同时另一个 `useEffect` 直接依据 `isAuthenticated` 决定是否 `router.push('/login')`
- 初始状态中 `isAuthenticated` 默认是 `false`

## 数据流/调用链

1. dashboard 页面冷加载
2. layout 初次渲染读取到 `isAuthenticated = false`
3. 重定向 effect 立即执行，推到 `/login`
4. `checkAuth()` 异步执行，即使稍后成功，也已经发生了错误跳转

## 已知问题

- 已登录用户直接打开项目深链接时会被误重定向
- 站内点击导航因已有页面状态和 hydration 完成，通常不会复现该问题

## 与本次需求相关的模块、接口、配置

- `api.auth.me()`
- `useAuthStore.checkAuth()`
- `layout.tsx` 中的 redirect effect

## 可能受影响的上下游

- 所有 dashboard 页面
- 登录态 loading 展示
- 首屏路由切换体验
