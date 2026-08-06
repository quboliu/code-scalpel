# TODO-023 后端设计

## Module

新增 `UserSession` Module：

- Interface：随机 session token、token hash 持久化、active 列表、current revoke、all revoke、rotation。
- Implementation：`auth_sessions` 表 + `auth.Service` 方法 + GORM Repository。

## 表结构

- `id`
- `user_id`
- `token_hash`
- `user_agent`
- `ip_address`
- `created_at`
- `last_seen_at`
- `expires_at`
- `revoked_at`

## Bearer 兼容策略

`middleware.Auth` 继续接受 JWT。新增 `AuthWithSession` seam：JWT 校验失败时，把 Bearer token 交给 session validator；若 session token 有效，设置：

- `user_id`
- `email`
- `session_id`

这样 CLI 可继续用 JWT，浏览器 BFF 可用可撤销 session token。

## Endpoints

- `GET /auth/sessions`：当前用户 active sessions。
- `DELETE /auth/sessions/current`：撤销当前 session；legacy JWT 调用为 no-op 204。
- `DELETE /auth/sessions`：撤销当前用户所有 active sessions。
- `POST /auth/sessions/refresh`：撤销当前 session 并返回新 session token。

登录/注册响应继续保留 `token` JWT 字段，同时新增 `session_token` 供 BFF 使用。
