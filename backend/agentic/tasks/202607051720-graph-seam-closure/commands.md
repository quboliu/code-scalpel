# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... agentic/tasks/202607051720-graph-seam-closure/{01,02,03}-*.md` | 通读需求、现状、设计文档 | 成功 |
| 2 | `sed -n '1,220p' agentic/tasks/202607051720-graph-seam-closure/commands.md` | 检查命令记录是否已存在 | 失败：文件不存在，后续补建 |
| 3 | `rg -n "type .*Reader\|type Readers\|func NewNeo4j..." pkg/graph/query pkg/graph/readmodel pkg/graph/query/neo4jstore` | 定位既有 reader、adapter 与 readmodel wiring | 成功 |
| 4 | `rg -n "func \(.*\) (GetKeyFlows\|GetTypeRelations\|GetInterfaceSurface\|EnsureVectorIndex\|GetEntityTextsForEmbedding\|WriteEmbeddings\|ExecuteRead\|ExecuteWrite)..." pkg/graph/neo4j` | 确认 Client 实际方法签名 | 成功 |
| 5 | `rg -n "return c\.|NewRawAdapter|func register|func makeHandler|neo4jclient" pkg/mcp/server.go` | 盘点 MCP 直调点与 RawAdapter 使用点 | 成功 |
| 6 | `rg -n "NewNeo4jProjectStructureLoader\|Neo4jProjectStructureLoader\|NewNeo4jEmbeddingGraph\|NewAutoEmbedder" .` | 定位 artifact / embedder 构造调用点 | 成功 |
| 7 | `rg -n "neo4j\.Client\|neo4jclient\.Client\|ExecuteRead\|ExecuteWrite" pkg/lexicon/neo4j.go tests/graphtest/graph.go scripts/migrate_v1.1_vocab.go pkg/generation/embedder.go` | 盘点事务逃生口与具体 Client 类型引用 | 成功 |
| 8 | `apply_patch` | 新增 FlowReader / TypeSurfaceReader、Neo4j adapters、readmodel 字段/getter/注册与单测 | 成功 |
| 9 | `apply_patch` | embedder / artifact 字段与构造函数改为本地窄接口 | 成功 |
| 10 | `apply_patch` | lexicon / graphtest / migrate 脚本改为本地事务接口 | 成功 |
| 11 | `apply_patch` | MCP 改为 readmodel getter 接口，cmd/mcp 构造 readmodel.NewNeo4j(client) | 成功 |
| 12 | `gofmt -w ...` | 格式化本次修改的 Go 文件 | 成功 |
| 13 | `rg -n "\*neo4j(client)?\.Client\|neo4jclient\.Client\|neo4j\.Client" --glob '*.go'` | 具体 Client 类型引用白名单预检 | 初次发现 tests/graphtest integration 与 tests/e2e helper 仍有具体类型签名，随后收窄 |
| 14 | `GOCACHE=/tmp/codex-gocache go build ./...` | 全仓编译验证 | 成功 |
| 15 | `GOCACHE=/tmp/codex-gocache go vet ./pkg/...` | pkg 范围 vet 验证 | 初次失败：`pkg/api/graph/graph_explorer_handler_test.go` 未跟上 `NewRateLimiter` 新签名 |
| 16 | `apply_patch` | 修正 graph explorer 单测的 `NewRateLimiter` 调用，补 `ratelimit.NewInProcessStore()` | 成功 |
| 17 | `GOCACHE=/tmp/codex-gocache go build ./...` | 修正后全仓编译复验 | 成功 |
| 18 | `GOCACHE=/tmp/codex-gocache go vet ./pkg/...` | 修正后 pkg 范围 vet 复验 | 成功 |
| 19 | `GOCACHE=/tmp/codex-gocache go test ./pkg/graph/... ./pkg/artifact/... ./pkg/lexicon/... ./pkg/mcp/... ./tests/graphtest/... -count=1` | 指定包测试复验 | 成功；integration build tag 默认未启用 |
| 20 | `rg -n "\*neo4j(client)?\.Client\|neo4jclient\.Client\|neo4j\.Client" --glob '*.go'` | 最终白名单 grep | 成功；仅剩 cmd/worker、readmodel.NewNeo4j、neo4jstore |
| 21 | `git status --short` / `git diff --stat` | 检查工作树与改动范围 | 成功；未 commit、未 push |
