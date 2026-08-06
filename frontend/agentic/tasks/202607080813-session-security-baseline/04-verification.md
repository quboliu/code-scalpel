# TODO-023 前端验证记录

## 自动化验证

- `npx vitest run src/__tests__/app/auth-bff-routes.test.ts src/__tests__/lib/session.test.ts src/__tests__/lib/api.test.ts src/__tests__/stores/auth-store.test.ts`：通过，4 个文件 38 条测试。
- `npm run typecheck`：通过。
- `npm run test`：第二次全量通过，118 个文件 603 条测试。第一次全量只有 `composer-browse-modal` 一条并发/时序断言失败；单独复跑通过，随后全量复跑通过。
- `npm run build`：通过，仅有既有 lint warnings。

## 部署验证

- `docker compose -f docker-compose.yml build frontend`：构建通过。
- `docker compose -f docker-compose.yml up -d frontend`：`codescalpel-frontend` 重建并启动。
- `docker inspect codescalpel-frontend ...`：确认 `CS_SESSION_COOKIE_SECURE=false` 已进入容器环境；当前 HTTP edge 下浏览器不会丢弃 session/CSRF cookie。
- `curl -D - http://127.0.0.1:8000/studio`：返回 200，并带 CSP、`X-Frame-Options`、`X-Content-Type-Options`、`Referrer-Policy`、`Permissions-Policy`。

## 浏览器验证

Playwright 真实浏览器路径：

- 经 `http://127.0.0.1:8000/login` 登录 demo account。
- 跳转 `/account` 后 active sessions 区块可见。
- 当前 session badge 可见。
- `cs_token` 在浏览器上下文中为 `HttpOnly`，且 HTTP edge 下不是 `Secure`。
- `cs_csrf` 可读、非 `HttpOnly`，且 HTTP edge 下不是 `Secure`。
- 页面截图落在 `.codex-scratch/202607080813-session-security-baseline/account-session-ui.png`。
- `consoleErrors=0`，`pageErrors=0`。

## 修正过的验证发现

首次 Playwright 验证暴露 CSP 拦截 Google Fonts：

- `style-src` 缺 `https://fonts.googleapis.com`。
- `font-src` 缺 `https://fonts.gstatic.com`。

已修正为只放行实际使用的 Google Fonts 源，复跑浏览器 console 门禁通过。
