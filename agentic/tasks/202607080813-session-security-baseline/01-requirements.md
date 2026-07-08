# TODO-023 需求：前端 CSRF、CSP 与会话管理

## 背景

核心业务请求已走 `/api/cs`，浏览器凭证已从 localStorage 迁到 HttpOnly cookie。但缺少 CSRF token、防御性 CSP、会话 rotation 调用和 active sessions 管理入口。

## 目标

- unsafe `/api/cs` 请求必须带 CSRF token，BFF fail-closed。
- 登录/注册设置 session cookie 与 CSRF cookie；刷新会话 rotation 更新二者。
- logout / logout all sessions 先撤销后端 session，再清本地 cookie。
- 账户页展示 active sessions，并提供 logout all sessions 操作。
- Next headers 下发基础 CSP 与安全响应头。

## 非目标

- 不做 OAuth / MFA。
- 不迁移所有 UI 文案系统，只补账户页必要文案。
- 不为第三方 iframe 做 CSP 例外；本项目页面默认禁止 framing。
