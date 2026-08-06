# 交付总结

本任务已闭环完成。新增 `POST /projects/:id/graph/layout/rebuild` 管理端点，只有项目 owner 可触发；端点返回 `202` 和 `started` / `already_running`，实际完成状态继续由既有 `layout_version` 查询接口体现。

实现上，`pkg/api/graph` 新增 layout rebuild DTO、handler 与 service 逻辑；service 复用最新成功 job 的 `completed_at.UTC().Format(time.RFC3339Nano)` 作为 `analysis_version`，与 worker 布局触发口径一致。API service 维护同进程同项目 running 标记，重复触发返回 `already_running`；实际计算复用 `pkg/graph/neo4j.LayoutPrecomputer`，底层 advisory lock 继续承担最终串行保护。`pkg/api/router.go` 在 server 已有 Neo4j client 时构建并注入 precomputer。

新增单测覆盖非 owner 鉴权、并发 already_running、最新成功分析版本键、HTTP 202 started 响应。已执行 `GOCACHE=/tmp/m7-rebuild-gocache go build ./...` 和 `GOCACHE=/tmp/m7-rebuild-gocache go test ./...`，均通过。验证报告已写入 `/tmp/m7-rebuild-report.md`。按要求未运行 git/docker。
