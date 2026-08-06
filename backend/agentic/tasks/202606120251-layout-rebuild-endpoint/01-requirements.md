# 需求分析

## 背景

M7 P3 验收需要在项目已经完成分析后，允许管理端直接触发布局预计算，不必重新跑分析任务。ADR 0021 的高可用故事也要求布局失败后可手动重试。

## 目标

- 新增 `POST /projects/:id/graph/layout/rebuild`。
- 仅项目 owner 可触发，沿用 `pkg/api/graph` 的认证与错误响应模式。
- 异步触发布局预计算，HTTP 不等待计算完成。
- 响应 `202`，JSON 为 `{ "status": "started" }` 或 `{ "status": "already_running" }`。
- `analysis_version` 取项目最新成功分析 job 的版本键，口径与 worker 触发布局一致。
- 同项目并发触发需要串行保护，返回进行中或避免重复计算。
- 覆盖单测：鉴权、`already_running`、版本键取值；禁止 `t.Skip`。
- 执行 `GOCACHE=/tmp/... go build ./...` 和 `GOCACHE=/tmp/... go test ./...`，结果写入 `/tmp/m7-rebuild-report.md`。

## 非目标

- 不新增长连接或轮询接口。
- 不改变既有 `layout_version` 查询接口。
- 不重新设计 Neo4j 布局算法或 worker 布局预计算流程。
- 不运行 git 或 docker 命令。

## 用户故事

- 作为项目 owner，我可以在布局失败或缺失时手动触发重建，随后通过现有图接口观察新的 `layout_version`。
- 作为非 owner，即使项目可读，我也不能触发布局重建。
- 作为运维验收者，我可以并发点击重建按钮，系统不会为同一项目启动重复的布局计算。

## 输入输出

- 输入：路径参数 `project_id`，JWT 中的 `user_id`。
- 输出：`202` 与 `status` 字段。异常按既有 graph API 风格返回 `401/403/404/409/500`。

## 影响范围

- `pkg/api/graph` handler、DTO、service。
- `pkg/api/router.go` 的 graph service 装配。
- `pkg/graph/neo4j` 的 precomputer 可复用边界。
- graph API 单测。

## 约束与风险

- 不能因为 API 重试绕过已有 advisory lock。
- 版本键必须和 worker 的 `CompletedAt.UTC().Format(time.RFC3339Nano)` 保持一致。
- 端点返回后后台 goroutine 失败只能靠日志和既有 `layout_version` 体现，不引入新状态表。
- 测试必须不依赖真实 Neo4j、Postgres 或 Docker。

## 验收

- owner 调用端点得到 `202 started` 并触发一次布局 precomputer。
- 同项目第二次并发调用得到 `202 already_running`。
- 非 owner 调用得到 `403`。
- fake precomputer 收到的 analysis version 等于最新成功 job 的 completed_at RFC3339Nano。
- `go build ./...` 与 `go test ./...` 结果真实记录到 `/tmp/m7-rebuild-report.md`。
