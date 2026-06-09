# 03 设计

## 变更（仅 web/app/src/app/providers.tsx）
QueryClient 增 `queryCache: new QueryCache({onError})` + `mutationCache: new MutationCache({onError})`，
onError=handleSessionExpiry：`error instanceof ApiError && error.status===401` 且当前 isAuthenticated → `useAuthStore.getState().logout()`。
logout 置 isAuthenticated=false → DashboardLayout（订阅该状态）重渲染 → 现有 router.push('/login')。
retry 由常量 1 改函数：401 返回 false（会话失效不重试），其余 failureCount<1（行为等价原 retry:1）。

## 复用 vs 新建
复用现有 logout + DashboardLayout 跳转；不引入新 redirect 路径（避免双跳）。

## 等价性 / 回归面
非 401 错误：onError 调用但 no-op；retry 行为对 401 外不变 → 正常操作零回归。
只认 401 不碰 403。已登出守卫避免登录页探测请求反复 logout。

## 回滚
git revert 单文件。
