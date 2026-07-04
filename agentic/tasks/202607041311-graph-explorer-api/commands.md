# commands.md — 202607041311-graph-explorer-api

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | 4× subagent 调研（Nebula Explorer 文档 / Neo4j Browser 文档 / v1 前端 graph 现状 / 后端 graph 能力面） | 需求与现状分析素材 | 成功，报告已汇总进 01/02 |
| 2 | puppeteer（frontend-verify harness）截图 `/graph` 与 `/graph?view=map` | 现状症状级取证 | 成功，console error 0，截图见会话 scratchpad |
| 3 | `git worktree add ../feat/graph-explorer-api -b feat/graph-explorer-api feat/studio-nodes` | 建任务分支 worktree（main 落后 46c，故基于 studio-nodes） | 成功 |
| 4 | `sed -n '1,260p' agentic/tasks/202607041311-graph-explorer-api/01-requirements.md`; `sed -n '1,320p' .../02-current-state.md`; `sed -n '1,420p' .../03-design.md` | 实施前完整阅读需求、现状、设计，确认本轮只做切片 1-3 | 成功 |
| 5 | `git status --short`; `rg --files pkg/api/graph pkg/graph`; `rg -n "RegisterRoutes|GraphSchema|GraphStatistics|SearchEntities|Neighbors|SubgraphByEntityIDs|FindAllPaths" pkg/api/graph pkg/graph -S` | 检查工作树与定位 handler/service/query seam | 成功，任务目录原本未跟踪；定位到既有 seam 与路由注册点 |
| 6 | 多次 `sed -n ...` / `rg -n ...` 读取 `pkg/api/graph/handler.go`、`analysis_handler.go`、`dto.go`、`service.go`、query seam、memstore fake、Neo4j adapter | 对齐既有 handler 模式、DTO、Service 注入与 fake 测试方式 | 成功 |
| 7 | `gofmt -w pkg/api/graph/dto.go pkg/api/graph/service.go pkg/api/graph/explorer_service.go pkg/api/graph/explorer_handler.go pkg/api/graph/service_readmodel_test.go pkg/graph/query/memstore/search_fake.go pkg/graph/query/memstore/traversal_fake.go pkg/graph/neo4j/client.go pkg/api/graph/graph_explorer_handler_test.go` | 格式化本轮 Go 改动 | 成功 |
| 8 | `go test ./pkg/api/graph/... ./pkg/graph/...` | 首次执行目标测试 | 失败：默认 `GOCACHE` 写 `/home/.../.cache/go-build`，沙箱只读 |
| 9 | `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/api/graph/... ./pkg/graph/...` | 使用 `/tmp` build cache 重跑目标测试 | 成功 |
| 10 | `GOCACHE=/tmp/code-scalpel-go-build go build ./...` | 全仓构建验证 | 成功 |
| 11 | `gofmt -w pkg/api/graph/dto.go pkg/api/graph/explorer_service.go pkg/api/graph/graph_explorer_handler_test.go`; `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/api/graph/... ./pkg/graph/...`; `GOCACHE=/tmp/code-scalpel-go-build go build ./...` | 统计 DTO 字段名修正后的最终格式化、测试、构建 | 成功 |
| 12 | （Claude review）`git diff` 逐文件审查 codex 产出；`grep` 审计各 seam 的 ID 命名空间（Neighbors=property id / SubgraphByEntityIDs=elementId / SearchEntities=elementId / FindAllPaths=property id 或 qualified_name） | 发现两处关键问题：共享 GetNeighborEntities 被改成 OR elementId 匹配（破坏索引、污染 RAG 热路径）；all-paths 直接传 elementId 会静默空结果 | 完成，定重写方案 |
| 13 | `git checkout feat/studio-nodes -- pkg/graph/neo4j/client.go pkg/graph/query/memstore/search_fake.go` | 还原 codex 对共享查询与 search fake 的改动 | 成功 |
| 14 | Claude 亲自实施：client.go 新增 `GetNeighborEntitiesByElementID` / `ResolveEntityElementIDs`（elementId seek）；`GraphBrowseReader` seam 增补 `NeighborsByElementID` / `ResolveElementIDs` + adapter + memstore fake；explorer_service 邻居改走 browse seam、all-paths 增加 elementId→traversal key 解析；移除 Service/ReadModel 的 searchReader 注入 | 探索器统一 elementId 命名空间，RAG 热路径零改动 | 成功 |
| 15 | 切片 4（Claude 亲自）：`Handler.WithQueryRateLimit` + router.go `graph_query` 限流器（1 rps / burst 3，RateLimitByUserOrIP）挂 `POST /graph/query`；新增 429 单测 | 裸 Cypher 逃生舱限流 | 成功 |
| 16 | `gofmt -w <本轮改动文件>`; `go build ./...`; `go test ./pkg/api/... ./pkg/graph/...` | 重写后全量构建与测试 | 全部通过 |
| 17 | `git merge --ff-only feat/graph-explorer-api`（主 checkout）; `docker compose -f deployments/docker-compose.yml build server && up -d server` | 合并部署线并重建 server 容器 | 成功，~20s 后 /health 200 |
| 18 | live 验证脚本（demo JWT + 六端点 curl + 限流连发 + 回归抽查） | 首轮症状级验证 | 发现 4 个问题：neighbors 带全量 embedding、空边集序列化为 null、search type 全空、限流串行打不出 429 |
| 19 | live Cypher `MATCH (n {project_id:$projectId}) WHERE n.kind IS NOT NULL RETURN count(n)` | 假设变证据：9006 节点 0 个有 kind 属性 | 证实 SearchEntities 的 kind 字段/过滤从未生效（seam 出生即死） |
| 20 | 修复：explorer 专用节点映射剥 embedding（+单测断言）；filterNeighborGraph 空边集改 `make([]GraphEdge,0)`；SearchEntities Cypher kind 走 label coalesce（共享根因修）；`go build && go test` | 三项修复 | 全部通过 |
