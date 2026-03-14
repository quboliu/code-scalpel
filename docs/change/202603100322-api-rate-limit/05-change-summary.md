# 05 修改说明

## 文档信息

- Task ID: `202603100322-api-rate-limit`
- 需求标题: API / 登录 / Observability 限流
- 日期: 2026-03-10

## 1. 改了什么

- 新增通用 rate limit middleware
- 为 `/auth/login` 和 `/auth/register` 挂载按 IP 限流
- 为 `/observability/overview` 挂载按用户优先、按 IP 回退的限流
- 新增 HTTP rate limited metrics

## 2. 为什么这么改

- 当前 API 没有入口保护，登录和 observability 是最容易被高频打到的接口
- 进程内限流 middleware 改动最小，能立刻提供基础保护
- 先覆盖最敏感入口，再决定是否扩大到更多 API

## 3. 改动文件清单

- [rate_limit.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/middleware/rate_limit.go)
- [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/auth/handler.go)
- [handler.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/observability/handler.go)
- [router.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/router.go)
- [metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go)
- [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-api-rate-limit/04-verification.md)
- [05-change-summary.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-api-rate-limit/05-change-summary.md)
- [06-closure.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-api-rate-limit/06-closure.md)

## 4. 配置 / 接口 / 数据变更

- 配置变更：无
- 接口变更：无路径变更，超限时新增 `429` 响应
- 数据库变更：无
- 新增 metrics：
  - `codescalpel_http_rate_limited_total{scope}`

## 5. 风险与回滚

- 风险：
  - 当前限流只在单实例内生效
  - 未来如果有批量自动化脚本，可能需要调整阈值
- 回滚方式：
  1. 删除 rate limit middleware
  2. 回退 auth / observability 路由挂载
  3. 回退 rate limit metrics
  4. 重建并重启 `server`

## 6. 已知限制

- 当前只覆盖 login/register 和 observability overview
- 当前阈值是代码内固定值
- 当前没有把 rate limit 指标展示到 observability 页面
