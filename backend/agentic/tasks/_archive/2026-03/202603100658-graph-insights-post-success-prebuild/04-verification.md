# 04 验证记录

## 文档信息

- Task ID: `202603100658-graph-insights-post-success-prebuild`
- 需求标题: 图谱洞察成功后预构建优化
- 日期: 2026-03-10
- 负责人: Codex

## 1. 构建验证

执行:

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/graph ./pkg/worker ./cmd/worker
docker compose -f deployments/docker-compose.yml up -d --build server worker worker-java-runtime worker-rust-runtime
```

结果:

- `go test` 通过
- `server`、`worker`、`worker-java-runtime`、`worker-rust-runtime` 均完成重建并启动

补充:

- 宿主机没有 `gofmt`，已使用临时 `golang:1.24` 容器执行格式化

## 2. 服务就绪验证

执行:

```bash
curl -sf http://localhost:8080/ready
curl -sf http://localhost:9091/ready
curl -sf http://localhost:9092/ready
curl -sf http://localhost:9093/ready
```

结果:

- API `ready`
- Go worker `ready`
- Java worker `ready`
- Rust worker `ready`

## 3. 大项目回归验证

测试项目:

- `48ebcc0e-5ed7-4346-8799-9ce38b210072`

测试任务:

- `6d07c135-250f-4912-b644-cf46e1d42f55`

结果:

- 任务成功完成
- worker metrics 出现:

```text
codescalpel_graph_insights_prebuild_total{language="go",result="success"} 1
```

- `graph_insight_snapshots` 中出现新版本:

```text
version = 2026-03-10T09:13:35.744677Z
built_at = 2026-03-10T09:14:13.467321Z
```

- 随后访问图谱洞察接口实测约 `0.015s`

说明:

- 大项目上验证了“成功后会后台预构建”
- 同时发现 snapshot 持久化不应依赖原超时上下文，因此补做了持久化上下文修正

## 4. 小项目精确验证

测试项目:

- `f3104e65-e367-4d7c-a2fa-31ea67a6329d`

测试任务:

- `30349c78-907e-4a18-b291-a53b23b553ab`

任务时间:

```text
started_at   = 2026-03-10T09:20:41Z
completed_at = 2026-03-10T09:21:08Z
```

worker 日志证据:

```text
2026-03-10T09:21:08.722708031Z job completed successfully
2026-03-10T09:21:19.300237555Z graph insights prebuild completed
```

数据库证据:

```text
version = 2026-03-10T09:21:08.711936Z
built_at = 2026-03-10T09:21:19.289005Z
```

结论:

- 新版本 snapshot 在任务成功后约 `10.6s` 内已经持久化
- 这是在用户访问图谱页前就完成的后台预构建

## 5. 首次请求验证

执行:

```bash
curl -sf http://localhost:8080/api/v1/projects/f3104e65-e367-4d7c-a2fa-31ea67a6329d/graph/insights
```

结果:

- 首次手动请求实测约 `0.006s`
- 返回 summary 与热点数据正常
- 请求未触发新的冷构建

## 6. 监控观察点

- `codescalpel_graph_insights_prebuild_total{language="go",result="success"}`
- `codescalpel_graph_insights_build_duration_seconds`
- worker 日志中的 `graph insights prebuild completed`

## 7. 验证结论

- 本次改动已经验证通过
- 成功任务后会自动异步预构建 graph insights snapshot
- 首次图谱洞察访问不再依赖用户触发冷构建
