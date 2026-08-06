# 03-design（Step 2 子切片）：QA 统一路面板构造器类型安全重写

## 背景与硬性约束

ADR 0016 §十「大改动零功能损失」：旧 RAG 路有的 QA 面板能力，新统一路必须等价迁移，不许「优雅降级 / 已知 gap」当借口。对等才许 cutover。

现有 `pkg/api/graph/unified_qa_panels.go` 在 adapter 里 re-parse 工具 `Output` 字符串、给每种 tool 猜 JSON 形状。live 实测 `list_packages`/`search_entities` 返回数据时 retrieval/graph 面板不出；且 `StepCompleteData.Output string` 经 `truncate(record.Output, 2000)` 截断后再 unmarshal，对大结果直接失败。脆弱、不工作。

## 现状关键链路（已溯源）

1. 工具 `Execute(ctx, args) (any, error)` 返回 concrete typed 值：
   - `search_entities` / `list_package_contents` → `[]neo4jclient.EntitySummary`
   - `list_packages` → `[]neo4jclient.PackageSummary`
   - `get_callers` / `get_callees` → `[]neo4jclient.CallerInfo`
   - `get_implementations` → `[]neo4jclient.ImplementorInfo`
   - `get_interfaces_of` → `[]neo4jclient.InterfaceInfo`
   - `execute_cypher` → `*neo4jclient.CypherQueryResult`
2. `Neo4jToolExecutor.Execute`（executor.go:80-89）拿到 typed `result any` 后 `json.Marshal` 成 string 返回——typed 值在此丢失。
3. `loop.go:1248` 把 string `truncate(.,2000)` 塞进 `StepCompleteData.Output` 后 emit `step_complete`。
4. `unified_qa.go` relay 把 `StepCompleteData` 喂给 `panels.observeStepComplete`，后者再 `json.Unmarshal` 字符串——双重序列化 + 截断。

5. 旧路（streaming）`AgentQAPipeline.RunStream`：
   - sources：来自 RAG retriever（`RetrievalSource`），非工具结果。
   - pipeline：检索 steps + 每工具一条 `PipelineStep{Name:"工具: X", Channel:"tool", DurationMs, Detail:reasoning}` + 综合 step；`TotalMs`。
   - graph：streaming 路 `AskQuestionStream` 不调 enrich，旧 streaming 实际不发 graph。
   - 旧非 streaming 路 `enrichResponseWithGraph` 用 `GetSubgraphByNames`（按 name，需 ≥2）。
   - `GetSubgraphByEntityIDs`（按 elementId）当前 QA 路未被调用，但更精确（实体工具结果带真实 `ID`）。

> 结论：统一路用工具结果直接产出三面板，能力 ≥ 旧 streaming 路（旧路 graph/cypher 都不出）。本次按工具结果 + `GetSubgraphByEntityIDs` 做，零损失对等。

## 方案：typed 通道 + type-switch 重写

### 变更点 1：打通 typed 通道（broadcaster + loop）

`StepCompleteData` 新增 `Result any`（`json:"-"`，不参与 SSE 序列化，仅进程内传递）。

- `ToolExecutor` 接口契约不改（`Execute(...) (string, error)`），draw/cody 不破。
- 新增可选接口 `TypedToolExecutor { ExecuteTyped(...) (any, string, error) }`，`Neo4jToolExecutor` 实现：返回 typed result + marshaled string。`CompositeToolExecutor`/`FilteredToolExecutor` 透传。
- `loop.go executeToolStepPB`：若 executor 实现 `TypedToolExecutor` 走它，typed result 放进 `StepCompleteData.Result`；否则退回旧 `Execute`。`Output` 仍是截断 string（draw/cody 消费不变）。

> 影响面：`Result` 是 `json:"-"`，SSE wire 不变；draw/cody 只读 `Output`/wire 字段；`ToolExecutor` 接口不改，所有现有实现/mock 不破。

### 变更点 2：重写 `unified_qa_panels.go`

删除所有「猜字符串」逻辑。type-switch 在 `StepCompleteData.Result` 的 neo4jclient 具体类型上：

```go
switch r := d.Result.(type) {
case []neo4jclient.EntitySummary:      // search_entities / list_package_contents
case []neo4jclient.PackageSummary:     // list_packages
case []neo4jclient.CallerInfo:         // get_callers / get_callees
case []neo4jclient.ImplementorInfo:    // get_implementations
case []neo4jclient.InterfaceInfo:      // get_interfaces_of
case *neo4jclient.CypherQueryResult:   // execute_cypher
}
```

- sources：每种 typed 实体 → `QASource`（按 ID/qualified_name/name|file 去重），emit `retrieval`。
- entity id 收集：实体工具带真实 elementId，收进 `entityIDs` 集合供 edges 用。
- graph nodes：从实体结果造 node，从 `*CypherQueryResult.Rows` 里挖 `_labels` 节点。
- cypher 表：`*CypherQueryResult` → columns/rows/total_rows，存住，`done` flush。

### 变更点 3：edges 等价迁移（调 GetSubgraphByEntityIDs）

`qaPanels` 持有 `subgraph func(ids []string) (*neo4jclient.GraphData, error)`（service 注入，闭包 `s.neo4jClient.GetSubgraphByEntityIDs(ctx, projectID, ids)`）。

- 收集 ≥2 个 entity id 后，在 graph emit 前调 subgraph，把 `Edges`（+ 补缺 `Nodes`）合进面板。与旧路「取子图边」对等，用真实 elementId 比旧 name-based 更准。
- 失败仅 log，不影响答案/sources/节点。

### 变更点 4：pipeline 从真实 step 合成

- 累积每 `step_complete`（tool）为 `PipelineStep{Name:"工具: "+ToolName, Channel:"tool", DurationMs, Detail:reasoning}`。
- `session_done` 时 `GetSession(sessionID)` 取 token/duration，合成 `PipelineMetadata{Steps, TotalMs, Usage}`，emit `pipeline`。
- 补一条 `{Name:"LLM 综合推理", Channel:"llm"}`，与旧路对齐。

### 前端契约（以前端为准）

- `retrieval` → `{sources: QASource[]}`
- `graph` → `{nodes, edges}`
- `pipeline` → `{steps:[{name,channel,hit_count,confidence,duration_ms,detail}], total_ms, usage:{prompt_tokens,completion_tokens,total_tokens}}`
- `done` → `{cypher, columns, rows, total_rows}`

### 不动项

核心统一契约（conversation/delta/tool_*/done/error/memory）不动；仍在 `UNIFIED_QA_ENABLED` flag 后。前端不动。

## 单测

用真实 `neo4jclient.*` 类型作为 `StepCompleteData.Result` 输入（非合成 JSON），断言 sources / graph nodes / edges（注入 fake subgraph）/ cypher 表 / pipeline 都正确产出。

## 验证

`go build ./...` + `go vet ./...` + `go test ./pkg/api/graph/... ./pkg/agent/...`（动 broadcaster/StepCompleteData，跑全 `pkg/agent`）。绝不 docker/live。

## 回滚

flag 关闭即回旧 RAG 路；`StepCompleteData.Result` 是 `json:"-"` 增量字段，移除不影响 wire。
