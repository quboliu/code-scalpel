# 交付

## 变更摘要

- 新增 `/api/auth/login`、`/api/auth/register`、`/api/auth/logout` BFF routes。
- 新增 `src/lib/server/session.ts`，集中处理 HttpOnly cookie、Secure/SameSite、legacy bearer fallback flag。
- `/api/cs` 默认只读取 HttpOnly cookie；请求头 Bearer 仅在 `CS_ALLOW_REQUEST_BEARER=1` 时接受。
- `useAuthStore` 不再把 JWT 写入 `localStorage` 或 JS 可读 cookie，`token` 字段保留为兼容空值。
- `auth.me` 和 `projects` 域改走 `/api/cs`，保证登录后的 `/codesets` 首屏可用。
- direct bearer 注入改为 `allowLocalBearer` runtime flag，默认关闭。
- Studio realStore 不再给 `/api/cs` 注入 Authorization。
- 修正 e2e login helper 和 Codesets smoke 断言，避免测试误点导航按钮和 strict mode 误报。

## 兼容说明

- 未迁移的业务域仍留给 TODO-021 系统收敛到 `/api/cs`。
- SSE / streaming 域仍保留 legacy direct path，但默认不会读取 localStorage token；需要兼容时必须显式配置 `allowLocalBearer`。
- 本次没有改后端 JWT 签发和过期策略。

## 下一步

推荐进入 TODO-021：逐域把核心业务 fetch 收敛到 `/api/cs`，优先迁移 dashboard 内仍依赖 direct `/api/v1` 的域，并给 SSE 单独设计 cookie/session 代理策略。
