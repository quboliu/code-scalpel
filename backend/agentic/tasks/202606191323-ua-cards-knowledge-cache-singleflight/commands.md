# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功；得到 `202606191323` |
| 2 | `sed -n ... knowledge_graph.go / service.go / knowledge_graph_types.go / knowledge_graph_builder.go` | 阅读 Knowledge endpoint、Service cache 与 DTO 现状 | 成功；确认只缓存 GraphResponse，不缓存 full response |
| 3 | `rg -n "knowledge|singleflight|cache|GraphResponse|GetProjectKnowledgeFacts|semantic" ...` | 查找相关 cache、singleflight、semantic merge 调用链 | 成功；确认已有 singleflight 依赖但只用于 insights |
| 4 | `mkdir -p agentic/tasks/202606191323-ua-cards-knowledge-cache-singleflight` | 创建任务目录 | 成功 |
| 5 | `apply_patch` | 创建任务文档 | 成功 |
| 6 | `git status --short --branch` | 确认当前分支与脏文件范围 | 成功；当前在 `main`，存在若干历史任务文档脏文件，本任务只处理 graph 与当前 task 目录 |
| 7 | `sed -n ... pkg/api/graph/service.go pkg/api/graph/knowledge_graph.go` | 复核 Service cache 与 Knowledge endpoint 当前实现 | 成功；确认 partial cache 改动位置与 endpoint 构建路径 |
| 8 | `rg -n "cardsUaKnowledge|cleanupExpiredLocked|GetCardsUaKnowledgeGraph|getCachedGraph|setCachedGraph|singleflight" pkg/api/graph` | 定位需要补齐的缓存、清理与 singleflight 位置 | 成功 |
| 9 | `apply_patch` | 更新 `Service` 新增 UA Knowledge full-response cache 初始化、helper、invalidation 与 cleanup | 成功 |
| 10 | `apply_patch` | 更新 `GetCardsUaKnowledgeGraph` 使用 full-response cache 与 `cardsUaKnowledgeGroup` | 成功 |
| 11 | `apply_patch` | 新增 UA Knowledge response cache 单测 | 成功 |
| 12 | `gofmt -w pkg/api/graph/service.go pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go` | 格式化 Go 文件 | 成功 |
| 13 | `git diff -- pkg/api/graph/service.go pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go` | 检查代码 diff | 成功；确认 API schema 不变 |
| 14 | `go test ./pkg/api/graph -run 'CardsUaKnowledge|KnowledgeGraph'` | 运行 Knowledge focused tests | 成功 |
| 15 | `go test ./pkg/api/graph -run 'TestGetCardsUaKnowledgeGraph|TestCardsUaKnowledgeResponseCache|TestBuildCardsUaKnowledgeGraph|TestGraphResponseFromKnowledgeFacts|TestMergeCardsUaSemanticAssets|TestBuildCardsUaKnowledgeTour'` | 运行 endpoint/cache/builder/semantic focused tests | 成功 |
| 16 | `go test ./pkg/api/graph` | 运行同包回归测试 | 成功 |
| 17 | `git diff --check -- ...` | 检查本任务 diff 空白问题 | 成功；无输出 |
| 18 | `git diff --stat -- ...` | 检查本任务 diff 范围 | 成功；确认代码改动集中在 graph 后端文件 |
| 19 | `git status --short --branch` | 复核提交前工作区状态 | 成功；确认除历史脏文件外，本任务待提交文件范围明确 |
| 20 | `git add ... && git commit -m ...` | 提交本任务改动 | 成功；提交本任务范围改动 |
| 21 | `git push` | 推送 `main` 到远端 | 成功 |
