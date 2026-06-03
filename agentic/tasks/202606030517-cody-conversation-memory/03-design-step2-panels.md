# 方案设计 · Step 2 收口 · QA 统一路面板回填

task: 202606030517-cody-conversation-memory

## 背景与目标

统一 QA 路（`UNIFIED_QA_ENABLED` flag 后）已能跑通核心循环：答案 delta、记忆、工具
start/result、done、conversation 事件全部 live 验证通过。**唯一 cutover 阻塞**：统一路
不再跑老 RAG 管线，因此 QA 前端的 sources / graph / cypher / pipeline 四个可视化面板
不再产出。本切片在统一 adapter 里从 graph-query 的 tool_result 解析回填这些面板事件，
达到与老 RAG 路的面板对等，作为 cutover 前提。

## 老 RAG 路面板 SSE 契约（以前端消费端为准实证）

前端消费端：`web/app/src/stores/useTaskStore.ts` 的 `readSSE` + `switch(event)`；面板
渲染：`web/app/.../codesets/[id]/qa/page.tsx`。逐一列出：

| 面板 | SSE 事件名 | data JSON 形状（前端实际读取的字段） | 后端老路产出处 |
| --- | --- | --- | --- |
| 检索来源 Sources | `retrieval` | `{ sources: QASource[] }`，`QASource = { name, qualified_name, entity_type, file, start_line, end_line, score, source }` | `handler.go:402` 从 `resp.Sources` 发 |
| 关系图谱 Graph | `graph` | `{ nodes: {id,type,name,properties}[], edges: {source,target,type}[] }`（前端读 `n.id/n.type/n.name/n.properties.qualified_name/n.properties.package`、`e.source/e.target/e.type`） | `handler.go:407` 从 `resp.Graph` 发（`enrichResponseWithGraph` 用 sources 实体 ID 拉 subgraph） |
| Cypher + 查询结果表 | `done`（终止事件） | `done.cypher` / `done.columns: string[]` / `done.rows: any[][]` / `done.total_rows: number` | `handler.go:412-419` 折进 `done` |
| 执行链路 Pipeline | `pipeline` | `{ steps: {name,channel,hit_count,confidence,duration_ms,detail}[], total_ms, usage }` | `handler.go:397` 从 `resp.Pipeline` 发 |

> 注：老 `agent_qa.go` 自身只发 `thinking/tool_start/tool_result/answering`；
> `retrieval/graph/pipeline/done(cypher)` 由 `handler.go:askQuestionSSE` 在拿到最终
> `QAResponse` 后一次性构造发出。

## 统一路数据来源

统一循环里图谱查询是 tool（`QAGraphToolNames` 白名单：`execute_cypher`/`search_entities`/
`list_packages`/`get_callers`/`get_call_hotspots` 等）。每个 tool 结果通过
`loop.go:executeNativeToolStepWithNum` 以 `step_complete` 事件流出，`Output` 字段是
**`json.Marshal(tool 返回值)` 后经 `truncate(output, 4000)`**（超大结果还会被
`resultMgr.ProcessResult` 换成磁盘指针摘要）。各 tool 结果 JSON 字段：

- `execute_cypher` → `CypherQueryResult{columns, rows, total_rows}`；rows 内的 neo4j
  node 被 `serializeCypherValue` 序列化为 `{_labels:[...], <props...>}`，relationship
  为 `{_type, _props}`。
- `search_entities` → `[]EntitySummary{id,name,kind,qualified_name,file,start_line,end_line,...}`。
- `list_packages` → `[]PackageSummary{path,name,...}`（或对象包裹）。

## 最终方案

新增 `pkg/api/graph/unified_qa_panels.go`：`qaPanels` 累加器，在 relay 循环里随
`step_complete` 边流边收：

1. **sources 面板（`retrieval`）**：拦截 `search_entities`/`list_packages`/
   `list_package_contents`/`get_callers`/`get_callees`/`get_implementations`/
   `get_interfaces_of` 的成功结果，解析成 `QASource`（按 qualified_name 去重，
   `source="graph"`，`score=0`——图谱精确查询非打分检索），**增量** emit `retrieval`
   （前端 handler 是 last-write-wins，发累计全集）。
2. **graph 面板（`graph`）**：从 `execute_cypher` rows 里递归挖出带 `_labels` 的 node
   map，转成前端 node 形状（`id/type/name/properties`），去重后增量 emit `graph`。
3. **cypher + 表格（`done`）**：`execute_cypher` 的 `{columns,rows,total_rows}` 暂存，
   query 串从 `tool_use` 事件的 `args.cypher` 抓取；在终止 `session_done` 时由
   `flushDone()` 折进 `done`（与老路同字段）。

`translateUnifiedEvent` 增加 `panels *qaPanels` 参数（nil 安全：传 nil 即关闭回填，
核心契约不变）。`relayUnifiedQAEvents` 每次 turn `newQAPanels()`。

## 对等性说明（诚实标注）

| 面板 | 对等程度 | 说明 |
| --- | --- | --- |
| sources `retrieval` | **近似** | 字段对齐；但 `score` 恒为 0（图谱查询无向量打分），前端 SourceCard 会显示 0%。语义来源不同（图谱命中 vs 向量检索） |
| graph `graph` nodes | **近似** | node 形状完整对齐；**edges 为空**——老路 edges 来自 `GetSubgraphByEntityIDs` 的进程内 subgraph 拉取，统一路只有 tool 结果文本，无法补边（除非 cypher 直接 RETURN relationship 且含端点 id）。前端 `graph.nodes.length>0` 即渲染，edges 缺失不致命 |
| cypher 表格 `done` | **近似** | 字段完整对齐；受 `truncate(4000)` / disk-pointer 限制——结果超 4000 字符或被换成摘要时 JSON 解析失败则跳过（best-effort），不影响答案/记忆/工具时间线 |
| pipeline `pipeline` | **不回填** | 老路 pipeline 是 RAG 三路融合 + 工具步骤的合成指标；统一循环无对应概念。前端 `buildExecutionChain` 在无 `pipeline` 时已有从 sources/cypher 推断的 fallback，故缺失可降级 |

## 兼容性 / 回滚

- 整条仍在 `UNIFIED_QA_ENABLED` flag 后；flag off 走老 RAG 路，零影响。
- 新增事件是**额外**面板事件，不替换 conversation/tool_start/tool_result/delta/done/error。
- 回滚：删 `unified_qa_panels.go`，`translateUnifiedEvent` 去掉 `panels` 参数即可。

## 验证方案

`go build ./...` + `go vet` + `go test ./pkg/api/graph/... ./pkg/agent/...`；新增 6 个
表格驱动单测覆盖 cypher→graph+done、entities→retrieval 去重、对象包裹、截断跳过、
失败步不产面板。live/docker 不在本切片（受约束禁止）。
