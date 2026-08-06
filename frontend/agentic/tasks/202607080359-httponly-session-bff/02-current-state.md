# 现状

## 已确认事实

- `src/stores/useAuthStore.ts` 的 `persistSessionToken` 同时写：
  - `localStorage.setItem('token', token)`
  - `document.cookie = cs_token=<token>`
- `zustand/persist` 只持久化 `token`，刷新后仍可恢复 JS 可读 token。
- `src/app/api/cs/[...path]/route.ts` 当前优先读取请求头 `Authorization: Bearer ...`，然后才读 `cs_token` cookie。
- `src/lib/studio/realStore.ts` 会从 `localStorage` 取 token 并注入到 `/api/cs/*` 请求头。
- `src/lib/api/_client.ts` 会从 `localStorage` 取 token 并注入直连后端请求。
- Dashboard layout 每次进入核心页面都会调用 `checkAuth()`，因此可以改成通过 `/api/cs/auth/me` 验证 HttpOnly session。

## 风险

- 如果只改 login 不改 register，注册后进入系统会因为 cookie 未写入而失败。
- 如果 `/api/cs` 继续默认接受 Authorization header，则 XSS 仍可通过 localStorage token 绕过 BFF session seam。
- 如果一次性迁移所有业务 fetch，会把 TODO-020 扩大成 TODO-021，风险和验证面积过大。

## 结论

本轮做最小可验证 session seam：BFF login/register/logout + `/api/cs` cookie-only 默认策略 + auth store 去 token 持久化。业务 API 全量收敛留给 TODO-021。
