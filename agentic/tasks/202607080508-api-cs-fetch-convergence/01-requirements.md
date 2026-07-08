# TODO-021 需求：收敛核心业务 fetch 到 /api/cs

## 背景

TODO-020 已把登录态迁移到 HttpOnly `cs_token` cookie，并提供 `/api/cs/*` BFF 代理。当前仍有大量前端调用通过 `/api/v1` 直连后端，部分调用点还手工从 `localStorage.token` 拼 Bearer header。这会让会话模型分裂，也会让 XSS 后的 token 暴露风险继续存在。

## 目标

- 普通认证 JSON API 默认通过 `/api/cs/*` 访问后端。
- 认证 binary / text / FormData / SSE 请求也具备 BFF 转发能力，不再依赖浏览器可读 token。
- 匿名公开接口保留显式 direct/public 通道，避免误要求登录。
- 清除 `src` 内业务代码对 `localStorage.getItem('token')` 的依赖。

## 非目标

- 不改 UI 偏好类 localStorage。
- 不改资产合同、Market capabilities 或后端业务语义。
- 不重构 Hocuspocus 协作服务本身，只迁移 collab-token 获取路径。

## 验收

- `src` 内不再出现业务代码读取 `localStorage.token`。
- `fetchApi`、`fetchApiBlob`、FormData 上传、text/plain 渲染、SSE 流均可通过 `/api/cs`。
- `/cody/public/*` 保留匿名 direct 请求，不被 BFF 登录态拦截。
- 类型检查、相关单测、构建和浏览器级登录/页面 smoke 通过。
