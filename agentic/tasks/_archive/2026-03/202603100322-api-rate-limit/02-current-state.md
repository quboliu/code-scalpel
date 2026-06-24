# 02 现状分析

## 文档信息

- Task ID: `202603100322-api-rate-limit`
- 需求标题: API / 登录 / Observability 限流
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [router.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/router.go) | 路由装配 |
| [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/auth/handler.go) | 登录 / 注册 |
| [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/handler.go) | observability 总览 |
| [middleware](/home/quboliu/WorkSpace/code-scalpel/pkg/api/middleware) | 现有中间件 |

## 2. 当前调用链

```text
Gin engine
  -> Recovery / Logger / Metrics / CORS
  -> auth routes
  -> protected routes
```

## 3. 当前实现机制

- 现有只有日志、认证、指标、CORS 中间件
- 没有任何 rate limit
- 超高频请求只会直接进入业务 handler

## 4. 已知问题

- `/auth/login` 容易被暴力高频调用
- `/observability/overview` 刷新过快会叠加数据库和 Prometheus 调用

## 5. 上下游影响

### 5.1 上游

- Web 登录页
- observability 页面刷新

### 5.2 下游

- auth service
- observability service
- PostgreSQL / Prometheus

## 6. 现状结论

最小可行路径是在 middleware 层增加进程内令牌桶限流，并在 auth 与 observability 路由单独挂载。
