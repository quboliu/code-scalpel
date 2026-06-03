# 交付总结 · Step 2 收口 · QA 统一路面板回填

task: 202606030517-cody-conversation-memory

## 任务目标

统一 QA 路 cutover 前的最后一块：在统一 adapter 里从 graph-query 的 tool_result 解析
回填 QA 前端的 sources / graph / cypher 面板事件，达到与老 RAG 路面板对等。

## 变更内容

- 新增 `pkg/api/graph/unified_qa_panels.go`：`qaPanels` 累加器，边流边从 `step_complete`
  的 tool 结果（`json.Marshal` 后的 JSON 串）解析面板数据。
  - `execute_cypher` → 暂存 `{columns,rows,total_rows}` + 从 rows 挖 neo4j node → `graph`
    增量事件 + 终止时折进 `done`（cypher/columns/rows/total_rows）。
  - `search_entities`/`list_packages`/`list_package_contents`/`get_callers`/`get_callees`/
    `get_implementations`/`get_interfaces_of` → 解析实体/包 → `retrieval` 增量事件（按
    qualified_name 去重，`source="graph"`）。
  - cypher 查询串从 `tool_use` 事件 `args.cypher` 抓取。
- 改 `pkg/api/graph/unified_qa.go`：`translateUnifiedEvent` 增加 `panels *qaPanels`
  参数（nil 安全）；`relayUnifiedQAEvents` 每 turn `newQAPanels()`；`step_complete`
  调 `panels.observeStepComplete`；`session_done` 用 `panels.flushDone()` 构造 `done`。
- 改 `pkg/api/graph/unified_qa_test.go`：`collectEvents` 适配新签名。
- 新增 `pkg/api/graph/unified_qa_panels_test.go`：6 个表格驱动单测。

前端**未改动**（现有 `useTaskStore.ts` 已消费 `retrieval`/`graph`/`done` 这些事件与
字段形状，回填后即点亮面板），故无需 `npm ci` / `tsc`。

## 面板对等结论

- **sources `retrieval`**：近似——字段对齐，`score` 恒 0（图谱精确查询非打分检索）。
- **graph `graph`**：近似——node 形状完整对齐，**edges 为空**（老路 edges 靠进程内
  subgraph 拉取，统一路无此数据，除非 cypher 直接 RETURN relationship）。
- **cypher 表格 `done`**：近似——字段完整对齐，受 `truncate(4000)`/disk-pointer 限制，
  超大结果解析失败则 best-effort 跳过。
- **pipeline `pipeline`**：不回填——统一循环无对应合成指标；前端有 fallback 推断可降级。

## 验证结果

- `go build ./...` 干净 EXIT=0。
- `go vet ./pkg/api/graph/... ./pkg/agent/...` 干净。
- `go test ./pkg/api/graph/... ./pkg/agent/...` 全 ok PASS（新增 6 用例 + 原 6 用例）。
- 受约束未跑 docker/live。

## 闭环结论

后端面板回填代码侧闭环。Cutover 前还差：
1. **live 症状级验证**（受本切片"绝不 docker/live"约束，未做）：隔离栈打开
   `UNIFIED_QA_ENABLED`，前端真实提问，puppeteer 截图确认 sources/graph/cypher 三面板
   渲染、对照老路差异符合"近似/缺 edges/缺 pipeline"的预期。
2. 决策是否接受 pipeline 面板缺失 + graph edges 缺失作为 cutover 后的已知降级，或
   后续 follow-up 补（edges 需 cypher 层显式 RETURN relationship 端点；pipeline 需在
   统一循环里合成新指标）。
