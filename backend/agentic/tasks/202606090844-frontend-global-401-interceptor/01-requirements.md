# 01 需求 — 前端全局 401 会话失效拦截

级别：A（前端，鉴权相邻）

## 背景
深水三域复核后，唯一经一手验证确认的真·小 bug：前端无全局 401 响应拦截。
现状：DashboardLayout 挂载时 checkAuth() 处理 401（me() 401→清 token→跳 /login），
但**会话中途** token 过期时，某个 useQuery 命中 401 后无全局处理 → 页面悬挂（不自动跳登录）。
providers.tsx 的 QueryClient 只有 retry:1，无 onError/401 处理（一手确认）。

## 目标
任意 query/mutation 命中 401 → 统一登出 → 复用现有 DashboardLayout 跳转到 /login。

## 非目标
- 不做 api.ts 拆分（机械维护性，单独评估）。
- 不碰 SSE 流的 401（qaStream/explainStream 绕过 React Query；残余项，记 backlog）。
- 403 不处理（已登录但无权，不应登出）。

## 验收
tsc 通过；正常带 token 页面无回归；无效 token 访问 dashboard → 跳 /login。
