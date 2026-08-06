# TODO-023 需求：后端可撤销浏览器会话基线

## 背景

TODO-020 已把浏览器凭证收敛到 HttpOnly cookie，TODO-021 已把核心业务请求收敛到 `/api/cs`。但 cookie 内仍是后端 JWT：JWT 在过期前不可撤销，无法真正支持 logout all sessions，也无法列出当前活跃浏览器会话。

## 目标

- 新增后端 `auth_sessions` 真源，浏览器 session token 必须可撤销。
- 登录/注册创建新 session token；刷新会话时 rotation：旧 session 失效，新 session 生效。
- 当前会话 logout 和 logout all sessions 都落到后端撤销。
- 提供 active sessions 列表，供账户页展示。
- 保持 CLI / legacy Bearer JWT 兼容，不破坏现有直接后端调用。

## 非目标

- 不引入 OAuth / SSO / MFA。
- 不重写所有 JWT 调用方；本任务只把浏览器 session 变成可撤销真源。
- 不做设备指纹，只记录 user agent、IP、创建时间、last seen、过期时间。
