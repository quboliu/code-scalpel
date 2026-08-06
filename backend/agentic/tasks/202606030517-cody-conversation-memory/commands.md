# 命令与工具记录

task: 202606030517-cody-conversation-memory

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep AutoMigrate / ContentBlock / sqlite` | 定位 AutoMigrate 集中处、ContentBlock 类型、sqlite 测试模式 | 成功，定位 cmd/server/main.go:120、pkg/agent/messages.go、engine_recovery_test.go |
| 2 | `go list -m gorm.io/datatypes` | 检查 datatypes 是否已是依赖 | 失败：not a known dependency（确认需新增） |
| 3 | `go get gorm.io/datatypes@latest` | 添加 datatypes.JSON 依赖（契约要求 Content datatypes.JSON） | 成功，added v1.2.7（含 mysql/edwards25519 transitive indirect） |
| 4 | `go build ./...` | Step 0a 全量构建 | 成功 EXIT=0 |
| 5 | `go test ./pkg/agent/... ./internal/models/...` | 跑相关包单测 | 成功，全 ok（pkg/agent、tools、drawtools、internal/models） |
| 6 | `go test ./pkg/agent/ -run 'TestGetOrCreate.../TestAppendMessage.../TestLoadHistory...' -v` | 验证三个新 store 测试 | 4 PASS（GetOrCreate 复用/新建、AppendMessage leaf/parent 链、LoadHistory 全轨迹正序、空会话） |
| 7 | `go vet ./pkg/agent/... ./internal/models/...` | 静态检查 | 干净 EXIT=0 |
| 8 | `gofmt -l <新建/改动文件>` | 格式检查 | 干净（无输出） |
| 9 | `go mod tidy` | 整理 datatypes 引入后的 go.mod/go.sum | 成功；build+test 复跑仍全绿 |

## Step 0b + 0c（contextmanager + 循环 store-backed）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 10 | Read 03-design.md / ADR 0016 / 0a 产物 | 对齐冻结契约 C3/C4 + 复用 0a models/store/messages | 成功，确认 0a `LoadHistory` 已返回 `[]agent.Message`、`GetOrCreateConversation(surface,entityID,userID)` 签名 |
| 11 | grep engine.go / session.go / router.go | 定位 loop/store 构造处与 Ask/Advisor 入口、userID 流向 | 成功，构造在 router.go:840-881；engine 是 package agent（不能 import contextmanager → 用注入闭包破环） |
| 12 | Write pkg/agent/contextmanager/{contextmanager.go,_test.go} | 实现 EstimateTokens/WindowToBudget/ToLLMMessages + 单测 | 成功 |
| 13 | `go test ./pkg/agent/contextmanager/...` | 跑 0b 单测（含不切散 tool 配对） | 成功 ok |
| 14 | Edit loop.go/engine.go/router.go | 0c 接线：loop 注入 ConversationStore+闭包、起手 prepend、每轮 AppendMessage；advisor/ask 透传 surface/entity/user | 成功 |
| 15 | `go build ./...`（第一次） | 全量构建 | 失败：toLLMFn 类型与 LoadHistory 返回不符（rows 已是 []Message） |
| 16 | Edit beginConversationMemory | LoadHistory 已返回 []Message，直接 windowFn(loaded)，toLLMFn 保留供 raw-row 转换 | 成功 |
| 17 | `go build ./...` | 全量构建 | 成功 EXIT=0 |
| 18 | `gofmt -w` 触动文件 | 格式化 | 成功 |
| 19 | `go vet ./pkg/agent/... ./pkg/api/...` | 静态检查 | 干净 EXIT=0 |
| 20 | `go test ./pkg/agent/... ./pkg/api/advisor/... ./pkg/api/agent/...` | 全量回归 + 新测 | 全 ok（agent / contextmanager / tools / drawtools；advisor/agent 无测文件） |
| --- | --- | **Step 1：Draw 接入统一循环** | --- |
| 21 | git checkout -b feat/draw-unified-loop | Step 1 分支（worktree agent-acf8fa66d535de5d5） | 成功 |
| 22 | Edit engine.go | 新增 DrawChatParams + RunDrawChat（走 executeFreeForm 带记忆，skill_allowed_tools 过滤 drawtools） | 成功 |
| 23 | Write service_unified.go | drawchat 统一路径：runUnified + translateLoopEvents + emitSourceFromToolResult | 成功 |
| 24 | Edit service.go/dto.go/router.go | Service 加 engine 字段+WithAgentEngine；Run 分流；Request 加 conversation_id；router 注入引擎 | 成功 |
| 25 | Edit chat-history.ts/useDrawAgentChat.ts | makeConversationId→crypto.randomUUID()；请求体带 conversation_id | 成功 |
| 26 | `go build ./...` | 全量构建 | 成功（无输出） |
| 27 | `go vet ./pkg/api/drawchat/... ./pkg/agent/` | 静态检查 | 干净 |
| 28 | Write service_unified_test.go | 翻译层单测（事件映射/source 抽取/ValidateSource 关口/终止） | 成功 |
| 29 | `go test ./pkg/api/drawchat/... ./pkg/agent/...` | 回归 + 新测 | 全 ok |
| 30 | `npm ci`（web/app，本 worktree 独立） | 装前端依赖（未 symlink 他 worktree） | 成功 |
| 31 | `npx tsc --noEmit` | 前端类型检查 | EXIT=0 |
| --- | --- | **Step 2：Graph QA 接入统一循环** | --- |
| 21 | grep/Read loop.go engine.go router.go graph/{handler,service,dto}.go rag/agent_qa.go qa/page.tsx useTaskStore.ts | 现状分析：QA 走 bespoke rag 管线；图谱查询已是统一 registry 的 tool | 完成 |
| 22 | Edit engine.go | + QAGraphToolNames、+ RunQA（surface=qa/entity/user/conv_id + skill_allowed_tools 注入 tool 集） | 成功 |
| 23 | Write pkg/api/graph/unified_qa.go | runner/resolver 接口 + SetUnifiedQARunner + AskQuestionStreamUnified + relay/translate adapter | 成功 |
| 24 | Edit service.go/dto.go/handler.go/router.go/config.go | Service 字段 + QARequest.conversation_id + askQuestionSSE 分支 + wiring + UNIFIED_QA_ENABLED flag | 成功 |
| 25 | Edit useTaskStore.ts | TaskEntry.conversationId + body 带 conversation_id + 处理 conversation SSE 事件 | 成功 |
| 26 | Write unified_qa_test.go | translate 6 用例 + 编译期接口守卫 | 成功 |
| 27 | `go build ./...` | 全量构建 | 成功 EXIT=0 |
| 28 | `go vet ./pkg/api/graph/... ./pkg/agent/... ./internal/config/...` | 静态检查 | 干净 EXIT=0 |
| 29 | `go test ./pkg/api/graph/... ./pkg/agent/... ./pkg/rag/...` | 单测 | 全 ok（含新 6 用例 PASS） |
| 30 | `go test ./pkg/api/...` | api 全量回归 | 仅 doccreation FAIL（既存 SQLite migration 漂移，与本改动无关；git diff 确认未碰 doccreation） |
| 31 | `npm ci`（web/app，非 symlink） | 装前端依赖 | 成功 |
| 32 | `npx tsc --noEmit` | 前端类型检查 | EXIT 0，零错误 |
| 33 | grep/Read 老 RAG 路 SSE 契约（handler.go / service.go / agent_qa.go / page.tsx / useTaskStore.ts） | 摸清前端消费端认哪些 event/字段渲染 sources/graph/cypher/pipeline 面板 | 成功，契约见 03-design-step2-panels.md |
| 34 | Read loop.go / broadcaster.go / dispatchTool / 各 graph tool / neo4j 结构体 | 确认 step_complete.Output 是 json.Marshal 后 truncate(4000) 的 tool 结果，及各结果 JSON 字段名 | 成功 |
| 35 | `go build ./pkg/api/graph/... ./pkg/agent/...` | 编译新增 unified_qa_panels.go + 改动 | 干净 EXIT=0 |
| 36 | `go build ./...` | 全量编译 | 干净 EXIT=0 |
| 37 | `go vet ./pkg/api/graph/... ./pkg/agent/...` | 静态检查 | 干净 EXIT=0 |
| 38 | `go test ./pkg/api/graph/... ./pkg/agent/...` | 单测（含新增 6 个面板回填用例 + 原 6 用例） | 全 ok PASS |
| 39 | grep/Read 溯源 typed 通道（tool.Execute→executor.Execute→loop/engine step_complete emit；doExecuteToolStep serial+parallel；旧 RAG enrichResponseWithGraph/RunStream pipeline） | 确认 typed any 在 executor.Execute 处 marshal 丢失；QA 走 executeFreeForm→doExecuteToolStep | 成功 |
| 40 | 改 broadcaster.go(+Result any json:"-") / types.go(+TypedToolExecutor) / executor.go(+ExecuteTyped) / composite_executor.go(透传) / engine.go(doExecuteToolStep 挂 typed result) | 打通 typed 通道 | 成功 |
| 41 | 重写 unified_qa_panels.go（type-switch 6 类 neo4jclient 具体类型 + GetSubgraphByEntityIDs 补边 + pipeline 合成） | 类型安全面板构造 | 成功 |
| 42 | 改 unified_qa.go（relay 注入 subgraph fetcher + projectID/sessionID + session_done emit pipeline + cypherFromArgs） | 接线 | 成功 |
| 43 | 重写 unified_qa_panels_test.go / 改 unified_qa_test.go（真实 neo4jclient typed 输入） | 单测 | 成功 |
| 44 | `go build ./pkg/agent/...` / `go build ./pkg/api/graph/...` | 分包编译 | 干净 EXIT=0 |
| 45 | `go test ./pkg/api/graph/...`（12 用例） | 面板 + translate 单测 | 全 PASS ok |
| 46 | `go test ./pkg/agent/...`（全包，动了 broadcaster/StepCompleteData） | 回归 | 4 子包全 ok |
| 47 | `go build ./...` + `go vet ./pkg/api/graph/... ./pkg/agent/...` + `gofmt -l` | 全量构建/vet/格式 | 全 EXIT=0 |
| 48 | 临时 json.Marshal 测 Result(chan) | 验证 json:"-" 排除不可序列化值，wire 字节不变 | 输出无 Result 字段，PASS |

## QA cutover 前补齐对等（零降级）补充

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 49 | grep/Read retriever.go/reranker.go/pipeline.go/router.go/engine.go/unified_qa*.go/service.go | 摸清 HybridRetriever/RRF/RetrievalMetadata/tool 注册/白名单/cypher-only 链 | 成功，确认复用点与导入无环（tools→rag→agent） |
| 50 | Edit pkg/rag/retriever.go | 新增 HybridRetrieveResult typed 结果 | 成功 |
| 51 | Write pkg/agent/tools/hybrid_retrieve.go | HybridRetrieveTool + RegisterHybridRetrieveTool（复用 Retrieve，未重写） | 成功 |
| 52 | Edit pkg/agent/engine.go | QAGraphToolNames append hybrid_retrieve | 成功 |
| 53 | Edit pkg/api/graph/unified_qa_panels.go | type-switch case + retrievalSteps + recordRetrievalMetrics + flushPipeline 合并检索行 | 成功 |
| 54 | Edit pkg/api/graph/service.go | 新增 askQuestionCypherOnlyStream（复用 askQuestionCypherOnly） | 成功 |
| 55 | Edit pkg/api/graph/unified_qa.go | AskQuestionStreamUnified RunQA 失败回落 cypher-only | 成功 |
| 56 | Edit pkg/api/router.go | 始终注册 hybrid_retrieve（embProvider 不可用也注册，优雅退化） | 成功 |
| 57 | Write hybrid_retrieve_test.go / unified_qa_panels_test.go(追加) / unified_qa_fallback_test.go | 真实形状单测 | 成功 |
| 58 | `go build ./...` + `go vet ./...` | 全量构建/vet | 全 EXIT=0，vet 无输出 |
| 59 | `go test ./pkg/api/graph/... ./pkg/agent/... ./pkg/rag/...` | 单测 | 全 ok（新用例全 PASS，含白名单守卫） |
| 60 | `go test -run 'Hybrid\|FallsBack\|CypherOnlyStream' -v` | 验证新用例实跑非 skip | 全 PASS；日志实证 cypher-only 兜底分支 |
| 61 | grep neo4jclient relationship 序列化形状 | 定位 serializeCypherValue（client.go:2317） | 成功；确认 relationship 只产 _type/_props 丢起止节点 |
| 62 | Read neo4j-go-driver dbtype/graph.go | 查 Relationship 真实字段 | 成功；StartElementId/EndElementId/Type/Props 确实存在 |
| 63 | Edit client.go serializeCypherValue | Node 补 _elementId；Relationship 补 _startElementId/_endElementId/_elementId | 成功 |
| 64 | Edit unified_qa_panels.go | harvestGraphValue 识别关系；addNodeFromMap 用 _elementId；新增 addEdgeFromMap；addCypherResult 改走 enrichEdgesAndEmitGraph | 成功 |
| 65 | Write serialize_cypher_test.go + 追加 panels_test 两用例 | 真实形状单测（驱动 Node/Relationship + cypher 关系行 + 子图补边） | 成功 |
| 66 | `go build ./...` + `go vet ./pkg/api/graph/... ./pkg/agent/...` | 全量构建/vet | 全 EXIT=0，无输出 |
| 67 | `go test ./pkg/api/graph/... ./pkg/agent/... ./pkg/graph/neo4j/...` | 单测 | 全 ok |
| 68 | `go test -run 'TestPanelExecuteCypher\|TestSerializeCypherValue' -v` | 验证新边用例实跑 | 5 PASS（关系行成边 / 纯节点子图补边 / 节点+关系序列化形状） |
## save_diagram tool（agent 存图到 Bucket）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 69 | grep/Read diagramset service.go + dto.go | 核 CreateDiagramSetRequest 字段 + Service.Create/CreateAIGenerated 真实签名（Bucket 草稿语义） | 成功；确认 Create 建 owner 草稿无 project |
| 70 | grep userID/options/ctx 注入路径（engine.go/loop.go/advisor.go） | 定位 userID 怎么进 tool（options["user_id"] → ctx） | 成功；确认工具/loop 单例，须走 per-call ctx |
| 71 | Write pkg/agent/actor_context.go | acting user 的 ctx 存取器（fail-closed） | 成功 |
| 72 | Edit pkg/agent/loop.go RunFreeForm | 顶部从 options["user_id"] seed WithActorUserID（additive） | 成功 |
| 73 | Write pkg/agent/tools/drawtools/save_diagram.go | SaveDiagramTool：调 CreateAIGenerated 建 Bucket 草稿，owner 取自 ctx | 成功 |
| 74 | Edit register.go / service_unified.go / SKILL.md | 注册 tool + 进 Draw 白名单（代码 + skill）+ 纪律改新建允许 | 成功 |
| 75 | Write save_diagram_test.go | 真实 Service+sqlite 单测：Bucket 草稿断言 + 缺 actor fail-closed + Validate | 成功 |
| 76 | `go test ./pkg/agent/tools/drawtools/... ./pkg/api/diagramset/...` | 首跑 | 失败：diagram_sets 缺 bound_paradigm_* 列（commit ff0c835e 引入的 pre-existing 测试库漂移） |
| 77 | Edit 两处 test sqlite schema | 补 bound_paradigm_body_snapshot / _snapshot_engine / _snapshot_version_no 三列 | 成功 |
| 78 | `go build ./...` + `go vet` + `go test ./pkg/agent/... ./pkg/api/diagramset/... ./pkg/api/drawchat/...` | 全量构建/vet/单测 | 全绿 |

## Step 3 — contextmanager Phase 2(压缩)+ Phase 3(cache)

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 69 | `git worktree add -b feat/contextmanager-phase2-3 ../feat/contextmanager-phase2-3 main` | 从 main 建隔离 worktree | 成功，base e0865fb0 |
| 70 | Read contextmanager.go / loop.go / conversation_store.go / models/conversation.go | 摸 Phase 1 + store-backed 循环现状 | 成功 |
| 71 | Read cc-context-port-spec.md §4/5/6 + Phase 2/3 port spec | 对标 CC 压缩/boundary/cache | 成功 |
| 72 | grep router.go agentLLMAdapter.ChatComplete + generation provider | 确认 DeepSeek 无 cache_control 字段、自动前缀缓存 | 成功 |
| 73 | Write contextmanager/compact.go | Compactor/CompactResult/boundary/MessagesAfterCompactBoundary/BoundaryToReplayMessages/9段模板 | 成功 |
| 74 | Write contextmanager/cache.go | Phase 3 PrefixStable + provider 能力文档 | 成功 |
| 75 | Edit loop.go | compaction 闭包字段+熔断 map+SetCompactor+maybeCompact+SummarizeHistory+beginConversationMemory 接入 | 成功 |
| 76 | Edit engine.go | SetCompactor/SummarizeHistory 透传 | 成功 |
| 77 | Edit router.go | 构造 Compactor(KeepRecentGroups=4)+SetCompactor 注入 | 成功 |
| 78 | Write compact_test.go / cache_test.go / compact_loop_test.go / compact_boundary_store_test.go | 真实形状单测（配对/熔断/boundary 落库回放） | 成功 |
| 79 | `go build ./...` | 全量构建 | EXIT=0 无输出 |
| 80 | `go vet ./...` | 全量 vet | EXIT=0 无输出 |
| 81 | `go test ./pkg/agent/...` | 单测 | 全 ok（首版 import cycle 已修：内部测试不 import contextmanager） |
| 82 | `go test ./pkg/agent/contextmanager/... -run 'Compact\|Boundary\|PrefixStable\|Window' -v` | 验证 Phase2/3 + Phase1 回归实跑 | 全 PASS |
| 83 | `go test ./pkg/agent/ -run 'MaybeCompact\|CompactBoundaryPersists' -v` | 验证熔断 + store 往返实跑 | 4 PASS |
| 84 | Edit engine.go / handler.go / api.ts / agent page.tsx | Step Ask：Ask 表面跨轮记忆（RunAskWithContext 增 conversationID 参数；DTO+handler 解析；前端客户端 mint/复用/新会话） | 成功 |
| 85 | Write pkg/agent/ask_conversation_memory_test.go | 真 UUID 写 conversation_id / uuid.Nil 不写 单测 | 成功 |
| 86 | `go build ./...` | 全量构建 | EXIT=0 |
| 87 | `go vet ./pkg/agent/... ./pkg/api/agent/...` | vet Ask 链 | EXIT=0 |
| 88 | `go test ./pkg/agent/... ./pkg/api/agent/...` | Ask 链单测 | 全 ok（新增 2 例 PASS） |
| 89 | `npm ci`（web/app，非 symlink） | 前端依赖安装 | EXIT=0 |
| 90 | `npx tsc --noEmit`（web/app） | 前端类型检查 | EXIT=0 |
| 91 | `go build ./...` | use_skill 切片全量构建 | EXIT=0 |
| 92 | `go vet ./pkg/agent/... ./pkg/api/...` | use_skill 切片 vet | EXIT=0 无告警 |
| 93 | `go test ./pkg/agent/tools -run Skill` | use_skill/list_skills 真实形状单测 | 全 PASS |
| 94 | `go test ./pkg/agent/...` | 回归确认 | 全 ok |
| 95 | `go test ./pkg/api/...` | 回归确认 | 仅 doccreation FAIL（schema 漂移，非回归） |
| 96 | `git stash -u; go test ./pkg/api/doccreation/...; git stash pop` | 验证 doccreation 失败为 base 既有 | clean base 同样 FAIL，确认非本切片回归 |

## QA 效率优化（收敛引导 + step 预算）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep RunQA/executeFreeForm/UNIFIED_QA_ENABLED | 定位 QA 路文件 | unified_qa.go / engine.go / loop.go / config.go |
| 2 | grep MaxSteps / skill_prompt / surface | 诊断预算与 prompt 现状 | MaxSteps 全局默认 20；RunQA 不设 skill_prompt 走默认 builder |
| 3 | `go build ./...` | 全量构建 | EXIT=0 |
| 4 | `go vet ./...` | vet | EXIT=0 无告警 |
| 5 | `go test ./pkg/api/graph/... ./pkg/agent/...` | 回归 + 新测 | 全 ok |
| 6 | `go test ./pkg/agent/ -run 'TestEffectiveMaxSteps\|...QAGuidance...' -v` | 新测专项 | 全 PASS |

## use_skill 动态收窄工具白名单 + 审计日志

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` / `rg -n "skill_allowed_tools\|allowed_tools\|use_skill\|list_skills\|tool" pkg/agent/loop.go pkg/agent/tools/use_skill.go pkg/agent -g'*.go'` | 确认分支与定位工具白名单、use_skill、dispatch 路径 | 成功；当前分支 `feat/useskill-scope`，定位到 native / streaming active registry 与 dispatch 缺口 |
| 2 | `sed -n ... pkg/agent/loop.go` / `sed -n ... pkg/agent/tools/use_skill.go` / `sed -n ... pkg/agent/*_test.go` | 阅读当前实现与测试辅助 | 成功 |
| 3 | `apply_patch` | 新增本切片 01-03 文档 | 成功 |
| 4 | `apply_patch` | 修改 `pkg/agent/loop.go`：新增 `liveToolScope`、接入 native / streaming、dispatch 校验 | 成功 |
| 5 | `apply_patch` | 修改 `pkg/agent/tools/use_skill.go`：触发动态 scope 收窄，更新并发安全与 playbook 说明 | 成功 |
| 6 | `apply_patch` | 新增 `pkg/agent/use_skill_scope_test.go` 单测 | 成功 |
| 7 | `gofmt -w pkg/agent/loop.go pkg/agent/tools/use_skill.go pkg/agent/use_skill_scope_test.go` | 格式化 | 失败；当前 PATH 中无 `gofmt` |
| 8 | `which go` / `find /usr/local/go /usr/lib/go /opt -name gofmt -type f` | 定位 Go 工具链 | 成功；`gofmt` 位于 `/usr/local/go/bin/gofmt` |
| 9 | `/usr/local/go/bin/gofmt -w pkg/agent/loop.go pkg/agent/tools/use_skill.go pkg/agent/use_skill_scope_test.go` | 格式化 | 成功 |
| 10 | `/usr/local/go/bin/go test ./pkg/agent/...` | agent 单测 | 失败；默认 Go build cache 写 `~/.cache/go-build`，沙箱只读 |
| 11 | `mkdir -p /tmp/claude-1000/go-build && GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go test ./pkg/agent/...` | 使用可写 cache 重跑 agent 单测 | 成功 |
| 12 | `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go vet ./...` | 全量 vet | 成功 |
| 13 | `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go build ./...` | 全量构建 | 成功 |
| 14 | `apply_patch` | 补充 native loop 级工具暴露收窄单测 | 成功 |
| 15 | `/usr/local/go/bin/gofmt -w ... && GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go test ./pkg/agent/...` | 格式化并重跑 agent 单测 | 成功 |
| 16 | `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go vet ./...` / `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go build ./...` | 最终 vet / build | 成功 |
| 17 | `/usr/local/go/bin/gofmt -w pkg/agent/use_skill_scope_test.go && GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go test ./pkg/agent/... && GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go vet ./... && GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go build ./...` | 补控制工具保留单测后最终全套验证 | 成功 |
| 18 | `git add pkg/agent/loop.go pkg/agent/tools/use_skill.go pkg/agent/use_skill_scope_test.go agentic/tasks/202606030517-cody-conversation-memory/...` | stage 本次变更准备 commit | 失败；实际 git index 位于父仓库 `.git/worktrees/code-scalpel-useskill/index.lock`，当前沙箱只读，无法创建 lock |
| 19 | `GOCACHE=/tmp/claude-1000/go-build /usr/local/go/bin/go test ./pkg/agent/...` / `git diff --check` | commit 阻塞记录后复核 agent 单测与 diff 空白 | 成功；单测 cached PASS，diff check 无输出 |
