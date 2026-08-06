# TODO-023 前端设计

## Module

新增 BFF 会话安全 Module：

- `src/lib/server/csrf.ts`：服务端双提交 CSRF 校验与 cookie 设置/清理。
- `src/lib/server/session.ts`：只保存后端 `session_token` 到 HttpOnly cookie。
- `src/lib/api/_client.ts`：unsafe same-origin BFF 请求自动带 `X-CSRF-Token`。

## CSRF Interface

- Cookie：`cs_csrf`，非 HttpOnly，SameSite=Lax，path=/。
- Header：`X-CSRF-Token`。
- Unsafe methods：`POST`、`PUT`、`PATCH`、`DELETE`。
- 校验失败：403 error envelope，`code=forbidden`。

## 会话操作

- `/api/auth/login` / `/api/auth/register`：优先使用后端 `session_token` 设置 `cs_token`，兼容旧 `token` fallback。
- `/api/auth/logout`：校验 CSRF，调用后端 `DELETE /auth/sessions/current`，再清 cookies。
- `/api/auth/logout-all`：校验 CSRF，调用后端 `DELETE /auth/sessions`，再清 cookies。
- `/api/auth/refresh`：校验 CSRF，调用后端 `POST /auth/sessions/refresh`，更新 cookies。

## UI

账户页新增 active sessions 列表和 logout all sessions 按钮，使用现有 `/api/cs` 读取 `GET /auth/sessions`。
