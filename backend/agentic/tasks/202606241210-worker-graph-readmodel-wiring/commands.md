# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构术语规则 | 成功 |
| 3 | `sed -n '1,220p' CONTEXT.md` | 读取领域词表 | 成功 |
| 4 | `rg --files docs/adr agentic/tasks | head -80` | 快速查看 ADR 与任务文档索引 | 成功 |
| 5 | `git status --short --branch` | 检查当前分支状态 | 成功，`main...origin/main` |
| 6 | `git log -5 --oneline --decorate` | 确认最近重构提交序列 | 成功 |
| 7 | `sed -n '1,90p' cmd/worker/main.go` | 查看 worker imports 与启动代码 | 成功 |
| 8 | `sed -n '160,205p' cmd/worker/main.go` | 查看 worker insights prebuilder 装配 | 成功 |
| 9 | `sed -n '120,150p' pkg/api/router.go` | 查看 API router Graph readmodel 装配 | 成功 |
| 10 | `rg -n "graphapi.NewService|graph.NewService|readmodel.NewNeo4j|WithReadModel" cmd/worker/main.go pkg/api/router.go cmd/server/main.go` | 搜索 Graph service 装配点 | 成功，确认 worker 漏注入 |
| 11 | `rg -n "PrebuildProjectInsights|insightsPrebuilder|insightsBuildOnSuccess|InsightsBuildOnSuccess" cmd/worker/main.go pkg/worker pkg/api/graph` | 搜索 worker insights 预热调用链 | 成功 |
| 12 | `sed -n '440,500p' pkg/api/graph/service.go` | 查看 `PrebuildProjectInsights` 实现 | 成功 |
| 13 | `sed -n '1,80p' pkg/api/router.go` | 查看 router import 中 readmodel 使用 | 成功 |
| 14 | `sed -n '210,250p' cmd/worker/main.go` | 查看 worker 配置传递 | 成功 |
| 15 | `sed -n '420,465p' pkg/worker/worker.go` | 查看分析后 insights 预热钩子 | 成功 |
| 16 | `rg -n "ErrGraphReadModelNotConfigured|readmodel not configured|insightReader" pkg/api/graph` | 确认缺少 readmodel 的错误模式 | 成功 |
| 17 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，`202606241210` |
| 18 | `mkdir -p agentic/tasks/202606241210-worker-graph-readmodel-wiring` | 创建任务文档目录 | 成功 |
| 19 | `gofmt -w cmd/worker/main.go` | 格式化 worker 启动入口 | 成功 |
| 20 | `git diff -- cmd/worker/main.go` | 检查代码 diff 范围 | 成功，只有 readmodel import 与注入 |
| 21 | `git diff -- agentic/tasks/202606241210-worker-graph-readmodel-wiring` | 检查任务文档 diff | 成功 |
| 22 | `git status --short` | 查看工作区改动 | 成功 |
| 23 | `go build ./cmd/worker` | 验证 worker 启动入口编译 | 成功 |
| 24 | `go test -count=1 ./pkg/api/graph ./pkg/worker ./pkg/graph/readmodel` | 跑直接相关 Graph/worker/readmodel 测试 | 成功 |
| 25 | `go test -count=1 ./pkg/api/... ./pkg/graph/query/... ./pkg/graph/readmodel` | 跑更宽范围 API 与 Graph query 测试 | 成功 |
| 26 | `rg -n "graphapi.NewService|readmodel.NewNeo4j|WithReadModel" cmd/worker/main.go pkg/api/router.go` | 静态确认 API 与 worker 都显式注入 readmodel adapter | 成功 |
| 27 | `git diff --check` | 检查 diff 空白与格式问题 | 成功 |
| 28 | `git status --short` | 提交前查看工作区改动 | 成功 |
| 29 | `git add cmd/worker/main.go agentic/tasks/202606241210-worker-graph-readmodel-wiring` | 暂存本切片代码与任务文档 | 成功 |
| 30 | `git status --short` | 确认暂存内容范围 | 成功 |
