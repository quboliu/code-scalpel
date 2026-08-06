# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status / branch / worktree list` | 确认隔离 worktree + 分支 + 干净树 | 成功，worktree-agent 分支干净 |
| 2 | Read symbols.go / code_graph_builder.go | 读 reader 白名单 + builder 映射/诊断段 | 成功，定位根因与死代码 |
| 3 | `grep CodeDisplayProjection/RelationEdges/EdgeTotals` | 追踪 builder 真实取数源（projection 非直读 reader） | 成功，发现 projection 层中介 + 第二处硬编码 |
| 4 | Read code_display_projection.go | 读 assembleCodeDisplayProjection 的 edgeTotals 枚举 + RelationEdges 不按类型过滤 | 成功 |
| 5 | `grep normalizeRelType / CardsUaCodeEdge / 前端 adapter` | 定位归一函数 + 边结构 + 前端文件 | 成功 |
| 6 | Read cardsUaCodeAdapter.ts | 确认 relEdge 透传、仅 symbol↔symbol 过滤 | 成功 |
| 7 | `grep cardsUaGraphGuards.ts` | 查前端边类型白名单门禁（全图否决） | 成功，定位 isCardsUaGraphEdge |
| 8 | Read cardsUaGraphTypes.ts (CARDS_UA_CODE_EDGE_TYPES) | 确认 inherits 在白名单、overrides 不在 | 成功 |
| 9 | `grep cardsModel.ts relType` | 确认 model 对 relType 纯透传无穷举 switch | 成功 |
| 10 | Read cardsUaGraphGuards.ts (parseDiagnosticsCountMap) | 确认诊断 count map 接受任意 key | 成功 |
| 11 | `grep EXTENDS/OVERRIDES 常量定义 + knowledge_facts` | 确认 IR enum + 持久化串 + 旁证列表 | 成功 |
| 12 | Read edge_naming.go + writer.go | 确认 RelationName(enum)=TrimPrefix → "EXTENDS"/"OVERRIDES" | 成功 |
| 13 | `grep ReadProjectRelEdges 全部 caller` | 发现 map_geojson.go 共享同一 reader（跨端影响） | 成功 |
| 14 | Read map_geojson.go relEdge 渲染段 | 确认 Map relType 纯透传，新增边属预期增益非回归 | 成功 |
| 15 | Read 既有测试（projection/builder/前端 adapter） | 匹配测试风格与 fixture | 成功 |
| 16 | `go build ./...`（基线） | 改前基线构建 | 退出 0 |
| 17 | `go test ./pkg/graph/neo4j/... ./pkg/api/graph/...`（基线） | 改前基线测试 | 两包 ok |
| 18 | Edit symbols.go / code_display_projection.go / code_graph_builder.go / cardsUaGraphTypes.ts | 实施根因修复（4 文件） | 成功 |
| 19 | `go build ./...`（改后） | 确认编译 | 退出 0 |
| 20 | Edit 三处测试文件 | 新增 projection/builder/前端测试 | 成功 |
| 21 | `gofmt -w <touched .go>` | 格式化 | 成功 |
| 22 | `go test ./pkg/graph/neo4j/... ./pkg/api/graph/...` | 跑 target 包测试 | 两包 ok |
| 23 | `go test -v -count=1 -run <新测试>` | 显式确认两新测 PASS 非缓存 | 均 PASS |
| 24 | `grep CARDS_UA_CODE_EDGE_TYPES in __tests__` | 确认无穷举 toEqual 断言会被新增项打破 | 无，安全 |
| 25 | `go vet` + `go test -count=1`（target 包） | vet + 绕缓存复跑 | vet 0；两包 ok |
| 26 | `npm ci`（web/app） | 安装前端依赖（worktree 无 node_modules） | 退出 0（347 包） |
| 27 | `npm test -- ua-cards`（web/app） | 跑 ua-cards vitest 全量 | 59 文件 / 281 测试全绿 |
| 28 | `npx vitest run ua-cards-code-native-adapter -t inheritance` | 单独确认新前端测试 PASS | 1 passed |
| 29 | `npx tsc --noEmit` | 类型检查 | 改动文件零错误；4 既有错误属未改文件、与本任务无关 |
| 30 | `git diff --stat / diff`（生产代码） | 复核改动最小且符合设计 | 成功 |
