# 02 现状 — commercial-e2e-skeleton

## 现有验证接缝

- `playwright.config.ts` 已存在，`baseURL` 由 `E2E_BASE_URL` 指定，默认 `http://localhost:3000`。
- `e2e/smoke.spec.ts` 已覆盖首页、登录、Codesets 列表、创建页草稿填写和 dashboard 导航。
- `e2e/helpers/auth.ts` 使用默认管理员账号走真实登录表单。
- CI 当前只跑 lint/typecheck/OpenAPI drift/vitest/build，不跑 e2e。

## 缺口

- 没有 Market owner / fork / reference 的全栈验证。
- 没有 Studio `/studio` shell 与 Space deep link 的浏览器验证。
- 没有 legacy `/workbench` alias 的浏览器验证。
- e2e 失败时虽有 Playwright trace/screenshot，但没有专门收集 console error、pageerror、API 非 2xx、意外写请求。

## 已存在脏文件

开始本任务时，前端已有未提交变更：`CLAUDE.md`、`openapi/openapi.yaml`、`package.json`、`package-lock.json`、`vitest.config.ts`，以及 `agentic/tasks/202607051645-runtime-config-injection/*` 未跟踪文档。本任务不暂存这些既有改动。
