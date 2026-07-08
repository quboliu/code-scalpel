# 验证

## 单元 / 类型 / 构建

- `npx vitest run src/__tests__/lib/session.test.ts src/__tests__/app/auth-bff-routes.test.ts src/__tests__/stores/auth-store.test.ts src/__tests__/studio/real-store-auth.test.ts src/__tests__/lib/api.test.ts src/__tests__/lib/runtime-config.test.ts`
  - 6 个测试文件通过，26 个测试通过。
- `npm run typecheck`
  - 通过。
- `npm run build`
  - 通过；仅存在既有 lint warnings。

## 浏览器级验证

临时前端：

- `CS_BACKEND_URL=http://127.0.0.1:8080 npx next dev -H 127.0.0.1 -p 3002`
- 未触碰正式 `:3000`。

真实后端 + 浏览器脚本：

- 通过登录表单提交到 `/api/auth/login`。
- 登录后进入 `/codesets`。
- `localStorage.getItem('token') === null`。
- `localStorage.getItem('auth-storage') === null`。
- `document.cookie` 不包含 `cs_token`。
- `/api/cs/auth/me` 返回 200 和当前用户。
- `POST /api/auth/logout` 返回 200。
- logout 后 `/api/cs/auth/me` 返回 401。

Playwright：

- `E2E_BASE_URL=http://127.0.0.1:3002 npx playwright test e2e/smoke.spec.ts --project=chromium -g "登录流程|Codeset 列表页|创建 Codeset"`
- warm server 复跑 3/3 通过。

## 取证发现

- 首次自定义脚本使用 `button[type="submit"]` 点到了导航 submit，而不是登录表单 submit；已把 e2e helper 改为 `form button[type="submit"]`。
- 首次 Playwright 相关用例中，Codesets 列表页错误文案断言使用 `page.locator('main')`，当前页面有嵌套 `<main>` 导致 strict mode 失败；已改为 `body` 范围。
- 初次并行跑浏览器脚本和 Playwright 时有 cold-start 并发干扰；串行复跑 session 行为通过，warm server Playwright 通过。
