# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功；得到 `202606191331` |
| 2 | `rg -n "buildProjectVersion\\(|latestCodeAnalysisVersion\\(|loadCardsUaSemanticAssets\\(|GraphVersion|version :=|cardsUaKnowledge" ...` | 查找 graph/UA Knowledge 版本调用点 | 成功；确认 UA Knowledge 与 insights 仍使用 `buildProjectVersion` |
| 3 | `sed -n ... knowledge_graph_semantic_loader.go knowledge_graph_space_loader.go` | 阅读 semantic assets 版本依赖 | 成功；确认 insights 用 graph version，lexicon/profile 有独立 latest run 策略 |
| 4 | `rg -n "AnalysisVersion:|analysisVersion|analysis_version" ...` | 核查 artifact/lexicon 版本体系 | 成功；确认 artifact dispatch 使用 analysis job ID |
| 5 | `apply_patch` | 创建任务文档 | 成功 |
| 6 | `sed -n ... service.go / knowledge_graph.go / tests` | 阅读 insights、drilldown 与测试辅助函数 | 成功 |
| 7 | `apply_patch` | 新增 `latestGraphAnalysisVersion` 并替换 UA Knowledge、insights、drilldown 版本来源 | 成功 |
| 8 | `apply_patch` | 新增 graph version 与 insights snapshot 回归测试 | 成功 |
| 9 | `gofmt -w pkg/api/graph/service.go pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go` | 格式化 Go 文件 | 成功 |
| 10 | `go test ./pkg/api/graph -run 'GraphAnalysisVersion|ProjectInsightsUsesLatestCodeAnalysis|CardsUaKnowledge|KnowledgeGraph'` | 运行 focused tests | 失败；测试 fixture 缺少 `graph_insight_snapshots` 表 |
| 11 | `go test ./pkg/api/graph -run 'TestGetProjectInsightsUsesLatestCodeAnalysisVersion|TestLatestGraphAnalysisVersionIgnoresLaterNonAnalysisJobs'` | 复核失败范围 | 失败；同一 fixture 缺表问题 |
| 12 | `apply_patch` | 在测试辅助函数中补 `graph_insight_snapshots` 最小 schema | 成功 |
| 13 | `gofmt -w pkg/api/graph/knowledge_graph_test.go` | 格式化测试文件 | 成功 |
| 14 | `go test ./pkg/api/graph -run 'GraphAnalysisVersion|ProjectInsightsUsesLatestCodeAnalysis|CardsUaKnowledge|KnowledgeGraph'` | 重新运行 focused tests | 成功 |
| 15 | `go test ./pkg/api/graph` | 运行同包回归测试 | 成功 |
| 16 | `git diff --check -- ...` | 检查本任务 diff 空白问题 | 成功；无输出 |
| 17 | `git diff --stat -- ...` | 检查本任务 diff 范围 | 成功；确认代码改动集中在 graph 后端文件 |
| 18 | `git status --short --branch` | 复核提交前工作区状态 | 成功；确认除历史脏文件外，本任务待提交文件范围明确 |
| 19 | `git add ... && git commit -m ...` | 提交本任务改动 | 成功；提交本任务范围改动 |
| 20 | `git push` | 推送 `main` 到远端 | 成功 |
| 21 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 部署后端最新构建 | 成功 |
| 22 | `curl -fsS http://localhost:8080/health` | 验证后端健康 | 成功；返回 healthy |
| 23 | `curl -fsS -o /tmp/cs-frontend-3000.html -w '%{http_code} %{size_download}\\n' http://localhost:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` | 验证 3000 前端入口可访问 | 成功；HTTP 200 |
