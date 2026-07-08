# TODO-023 前端现状

## 现状

- `cs_token` 是 HttpOnly cookie，但值仍是后端 JWT。
- `src/app/api/auth/logout/route.ts` 只清 cookie，不通知后端。
- `/api/cs` 对 POST/PUT/PATCH/DELETE 没有 CSRF gate。
- `next.config.js` 只有 `__cs-config.js` 的 cache header，没有全站 CSP。
- `account/page.tsx` 只有 profile/avatar，没有 active sessions。

## 风险

- SameSite=Lax 降低 CSRF 风险，但不能替代写请求 token 校验。
- 浏览器 logout 仅本地生效，被复制的 JWT/session token 仍可用。
- 没有 active sessions 入口，用户无法发现或清理其他浏览器会话。
