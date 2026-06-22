# 03 方案设计 —— 接代码检索进 profile

## 复用的既有能力（不重写）

- `rag.HybridRetriever.Retrieve(ctx, projectID, query, topK) → []RetrievalResult`（向量+全文+图邻居 RRF；无 embedding provider 时降级全文+图邻居）。
- `rag.ContextAssembler.Assemble(ctx, projectID, results, schema) → string`：`enrichWithSourceCode` 取真实源码（`files.Service.GetContentByProjectID` + 行切片，Method 带父结构体），`formatResultEntry` 产 `file:line` + 签名 + ```代码块。
- worker 依赖齐全：`neo4jstore.NewSearchAdapter(neo4jClient)`（SearchReader）、`embeddingProvider`、`filesapi.NewService(db, s3)`。

## 抽象与接线

1. **pkg/artifact** 新增小接口（解耦，不让 artifact 依赖 rag/files）：
   ```go
   type CodeContextProvider interface {
       RetrieveSourceContext(ctx, projectID string, queries []string) (string, error)
   }
   ```
   `ProfileHandler` 加 `codeContext` 字段 + `WithCodeContext` setter（可选；nil 时退回原行为）。

2. **cmd/worker/main.go** 实现适配器 `ragCodeContextProvider{retriever, assembler}`：
   - 对每个 query 调 retriever.Retrieve(topK=4)，跨 query 合并、按 EntityID 去重、总量截断（≤10），调 assembler.Assemble 返回源码上下文串。
   - `NewProfileHandler(...).WithCodeContext(provider)`（neo4j+s3 齐备才构造）。

3. **seed 查询派生**（`ProfileHandler.Handle`，从已载入 evidence）：
   top 热点函数名（≤4）+ top 热点包名（≤3）+ 项目名，去重。这些是项目最中心的代码，检索它们 + 图邻居即得代表性源码。

## prompt 变更

`buildProfilePrompt` 增「代表性源码（含 file:line，来自代码检索）」节，注入 assembler 返回串；约束新增：
- 「深入剖析」「重要包/函数」等节须**引用上方真实源码片段**，并标注 `file:line`；
- 不得编造未出现在源码/图谱证据中的实现细节。

## 兼容性 / 回滚 / 降级

- 纯增量：codeContext nil 或检索为空 → prompt 不加源码节，行为同今。
- embedding 不可用 → 降级全文+图邻居（仍读到源码）。
- token 预算：assembler maxTokens 设 ~6000，总检索实体 ≤10，控制 prompt 体量。
- 回滚 = 去 WithCodeContext 接线。无 schema/前端变更。需 rebuild worker（Go 改动）；profile 重生成即生效（无需 reseed 图谱）。

## 验证

- 单测：seed 查询派生（从 evidence 取 top 名、去重、上限）；注入函数（有源码串则加节）。
- `go build ./...` + `go test ./pkg/artifact/`。
- live：rebuild worker → 重生成 dogfood profile → 正文含真实源码片段 + file:line；生成无错。
