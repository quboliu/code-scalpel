# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && git log -2 --oneline` | 确认上一轮提交与工作区状态 | 成功，仅有两个既有无关脏文件 |
| 2 | `sed -n '1,220p' internal/models/lexicon_term.go` | 阅读 LexiconTerm 模型 | 成功 |
| 3 | `sed -n '1,220p' internal/models/graph_insight_snapshot.go && rg "graph_insight_snapshots..."` | 阅读 GraphInsightSnapshot 模型与调用点 | 成功 |
| 4 | `date +%Y%m%d%H%M` | 生成 task-id 时间戳 | 成功，`202606190455` |
| 5 | `multi_agent_v1.spawn_agent` | 并行调研 Lexicon 资产接入 | 已启动 explorer `James` |
| 6 | `multi_agent_v1.spawn_agent` | 并行调研 Insights/Profile 资产接入 | 已启动 explorer `Einstein` |
| 7 | `docker exec codescalpel-postgres psql -U codescalpel ...` | 尝试读取 live DB 语义资产 | 失败，角色 `codescalpel` 不存在 |
| 8 | `docker exec codescalpel-postgres psql -U postgres -d codescalpel ...` | 统计 `lexicon_terms`、`graph_insight_snapshots`、`artifact_runs` | 成功，确认 live Lexicon terms 在最新 failed run 上 |
| 9 | `rg -n "ArtifactRunStatus|ArtifactTrackLexicon|type ArtifactRun|TableName.*artifact" internal/models pkg -g '*.go'` | 确认 artifact run 常量与模型 | 成功 |
| 10 | `gofmt -w pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_semantic_assets.go pkg/api/graph/knowledge_graph_semantic_loader.go pkg/api/graph/knowledge_graph_test.go` | 格式化本轮 Go 改动 | 成功 |
| 11 | `go test ./pkg/api/graph` | 后端 graph 包单元测试 | 成功 |
| 12 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 部署新 server 到 3000 live 栈背后的 8080 API | 成功 |
| 13 | `curl /api/v1/projects/.../graph/knowledge` | 验证 API payload 语义资产数量 | 成功，2146 nodes / 4592 edges，120 Lexicon nodes，25 claim，1 source，25 cites |
| 14 | `node .agents/skills/frontend-verify/verify.cjs` 派生脚本 | 真实浏览器验证 Cards Knowledge 画布 | 第一次 `CS_API_URL` 少 `/api/v1` 导致 login 404；第二次普通 click 未切换模式；第三次 DOM 事件点击成功 |
| 15 | `multi_agent_v1.close_agent` | 关闭 `James` / `Einstein` 两个 explorer | 成功 |
