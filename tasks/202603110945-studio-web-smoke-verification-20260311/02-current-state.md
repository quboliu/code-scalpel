# 202603110945-studio-web-smoke-verification-20260311 现状分析

## 当前功能实现位置

- Studio 页面主实现：`web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- 前端 API 封装：`web/app/src/lib/api.ts`
- 登录态存储：`web/app/src/stores/useAuthStore.ts`

## 关键代码路径

- 登录页调用 `api.auth.login`，并将 token 写入 `localStorage`
- Dashboard layout 依赖登录态决定是否跳转到 `/login`
- Studio 页面通过 React Query 拉取：
  - 项目详情
  - 模板列表与模板详情
  - generation runs
  - artifacts
  - artifact content
  - artifact feedback
  - artifact report
  - artifact lineage

## 数据流/调用链

- 浏览器登录后持有 bearer token
- 页面通过 `api.ts` 自动附带 `Authorization` 请求头
- Studio 页面根据所选 artifact 联动查询 content、feedback、report、lineage
- 页面状态切换通过本地 state 实现，不额外请求路由

## 已知问题

- 仓库内没有现成的 Playwright/Cypress 脚本
- 登录使用 `localStorage`，不便直接用纯 HTTP 请求模拟完整页面行为

## 与本次需求相关的模块、接口、配置

- `GET /api/v1/projects/:id`
- `GET /api/v1/templates`
- `GET /api/v1/templates/:id`
- `GET /api/v1/generation/runs/:id`
- `GET /api/v1/projects/:id/generation/runs`
- `GET /api/v1/projects/:id/artifacts`
- `GET /api/v1/artifacts/:id/content`
- `GET /api/v1/artifacts/:id/report`
- `GET /api/v1/artifacts/:id/feedback`
- `GET /api/v1/artifacts/:id/lineage`

## 可能受影响的上下游

- 前端 Studio 页面展示逻辑
- 浏览器登录态与本地存储
- 后端 artifact / generation / template API 返回结构
