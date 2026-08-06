# 需求

## 任务

TODO-020：建立 HttpOnly session BFF 登录接缝。

## 背景

当前浏览器端把 JWT 写入 `localStorage` 和 JS 可读 cookie。任何 XSS 都可以直接读取 bearer token。商业 SaaS 场景下，这不是可接受的会话模型。

## 范围

- 登录和注册后由 Next BFF route 写入 HttpOnly session cookie。
- 前端 auth store 不再把 JWT 持久化到 `localStorage` 或 JS 可读 cookie。
- `/api/cs` 默认只从 HttpOnly cookie 取 token。
- logout 清理 HttpOnly cookie 和遗留本地 token。
- 保留 direct bearer 兼容入口，但必须显式开启 feature flag，默认关闭。

## 非目标

- 不迁移所有业务 fetch 到 `/api/cs`；这是 TODO-021。
- 不改后端 JWT 签发机制。
- 不引入 refresh token / session list；这是 TODO-023。

## 验收

- 登录后 `localStorage.getItem('token') === null`。
- 登录后 `document.cookie` 读不到 `cs_token`。
- 登录后 `/api/cs/auth/me` 返回当前用户。
- logout 后 `/api/cs/auth/me` 返回 401。
- 单测覆盖 BFF route、auth store 和 `/api/cs` 默认拒绝 Authorization header 注入。
