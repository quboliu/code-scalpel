# 设计

## Module 形状

新增 `src/lib/server/session.ts`：

- `SESSION_HEADER_ALLOWLIST_ENV`：显式兼容 flag。
- `sessionCookieOptions()`：统一 HttpOnly cookie 属性。
- `setSessionCookie(response, token)`：登录/注册成功后写 cookie。
- `clearSessionCookie(response)`：logout 或失效时清 cookie。
- `readSessionToken(req)`：默认只读 HttpOnly cookie；仅在 flag 开启时接受请求头 Bearer。

这个 Module 的 Interface 很小，Implementation 集中处理 cookie、兼容 flag 和 legacy 行为。

## BFF routes

- `POST /api/auth/login`：转发到后端 `/auth/login`，成功后设置 HttpOnly cookie，响应体继续返回 `{user}` 和兼容字段 `token: null`。
- `POST /api/auth/register`：转发到后端 `/auth/register`，成功后设置 HttpOnly cookie，响应体同上。
- `POST /api/auth/logout`：清理 HttpOnly cookie。

## 前端状态

- `useAuthStore.token` 暂时保留为类型兼容字段，但始终为 `null`。
- login/register 成功只设置 `user/isAuthenticated`。
- checkAuth 调 `/api/cs/auth/me`，不再依赖 localStorage token。
- logout 调 BFF logout route，失败也本地清理。

## `/api/cs`

- 从 `readSessionToken(req)` 取 token。
- 默认拒绝客户端请求头 Authorization。
- 需要兼容旧调试路径时，显式设置 `CS_ALLOW_REQUEST_BEARER=1`。

## 兼容边界

- 直接后端 API 的迁移留给 TODO-021。
- 本轮只保证登录后核心 `/api/cs` 路径可用，且 token 不再对 JS 可读。
