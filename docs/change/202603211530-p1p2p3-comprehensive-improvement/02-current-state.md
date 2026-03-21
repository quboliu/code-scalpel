# 现状分析：P1/P2/P3 综合改进计划

## 前端导航现状

### 两套并行路由树

#### `/codesets/[id]/*`（项目管理 + 操作）
Tabs: Overview | Upload | Graph | Files | QA | Profile | Agent | Studio
- Layout: `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`
- QA 页面: `codesets/[id]/qa/page.tsx` (523 行，含 RAG QA + Cypher 控制台)
- Agent 页面: `codesets/[id]/agent/page.tsx` (533 行，含策略选择 + 自由问答 + SSE 流式)

#### `/graph-db/[codesetId]/*`（图探索 + 分析）
Tabs: Explorer | Catalog | Analysis | Query | QA | Insights
- Layout: `web/app/src/app/(dashboard)/graph-db/[codesetId]/layout.tsx`（含 codeset 切换器）
- QA 页面: `graph-db/[codesetId]/qa/page.tsx` (378 行，功能与上方 QA 类似但更简单)
- Analysis 页面: `graph-db/[codesetId]/analysis/page.tsx` (504 行，6 个分析面板)

### 核心问题
- 同一个 QA API (`POST /graph/qa`) 被两个不同页面调用
- Agent 只在 codesets 下有入口
- Analysis 只在 graph-db 下有入口
- 用户需要在两个导航体系间切换才能使用全部功能

### 顶部导航
- `web/app/src/components/layout/top-navbar.tsx`
- 导航项: Codesets | Doc Templates | Graph Templates | Tasks | Graph DB

## Agent execute_cypher 现状

- Agent 有 21 个工具，全部是预定义的 Neo4j 查询
- 无 execute_cypher 工具 → Agent 遇到 21 个工具覆盖不了的场景无能为力
- `ExecuteCypherQuery()` 方法已有完整实现（`pkg/graph/neo4j/client.go:1912-1953`）
- 已有 `ValidateReadOnlyCypher()` 安全验证
- 添加工具只需在 `executor.go` 中增加 ToolInfo 和 case 分支

## QA 对话上下文现状

- `QARequest` 只有 `Question string` 字段，无 history
- 每次提问独立处理，无法追问
- LLM 调用使用单条 SystemPrompt + UserPrompt，无多轮消息
- `CompletionRequest` 结构体只有 SystemPrompt 和 UserPrompt 两个字段

## QA 流式输出现状

- `DeepSeekClient.CompleteStream()` 已实现完整的 SSE 逐 token 流式（`pkg/generation/deepseek.go:158-244`）
- `StreamCallback` 类型: `func(content string, done bool)`
- **但** `CompletionProvider` 接口只定义了 `Complete()`，没有 `CompleteStream()`
- QA handler 的 `askQuestionSSE()` 是伪流式：先等 `Complete()` 完成，再一次性发 SSE 事件
- RAG pipeline 也只调用 `Complete()`

## Embedding 自动化现状

- Neo4j 已有 `EnsureVectorIndex()`、`GetEntityTextsForEmbedding()`、`WriteEmbeddings()` 方法
- **但没有任何地方在分析完成后自动调用这些方法**
- Worker 分析完项目后只更新 Job 状态，不触发 embedding 创建
- 导致大多数部署中 RAG 路径不可用，QA 降级为纯 Schema 生成

## Agent + Generation 现状

- Agent: ReAct 循环，19+ 工具，生成 Markdown 报告
- Generation: 模板 + 单次 LLM 调用，有版本管理和反馈机制
- 两者共用 DeepSeek LLM 但各自初始化
- Generation 有独立的 worker 进程
- 合并需要较大架构改动

## 成本控制现状

- 无 token 使用量追踪
- 无 per-session budget
- LLM 调用无计量

## Agent 错误恢复现状

- `executeToolStep()` 中工具失败只记录错误到 step，不重试
- Planner 下一轮可以看到错误并选择替代工具（但提示词引导不够强）
- 无自动重试机制
