# 05-delivery（Step 2 子切片）：QA 统一路面板构造器类型安全重写

## 任务目标

ADR 0016 §十「零功能损失」：把 QA 统一路的面板构造从「re-parse 截断的 Output 字符串 + 猜 JSON 形状」重写为**类型安全 type-switch 在 neo4jclient 具体类型上**，与旧 RAG 路完全功能对等（sources / cypher / graph nodes / **graph edges** / **pipeline** 全量）。重写非补丁。

## 变更说明（已完成）

### 1. typed 通道（broadcaster + executor + loop）

- `pkg/agent/broadcaster.go`：`StepCompleteData` 新增 `Result any`（`json:"-"`，仅进程内）。
- `pkg/agent/types.go`：新增可选接口 `TypedToolExecutor { ExecuteTyped(...) (any, string, error) }`；`ToolExecutor` 不改。
- `pkg/agent/executor.go`：`Neo4jToolExecutor.ExecuteTyped` 返回 typed result + 原 string；`Execute` 改为薄封装。
- `pkg/agent/composite_executor.go`：`CompositeToolExecutor` / `FilteredToolExecutor` 透传 `ExecuteTyped`（feature-detect，generation 工具退回 nil typed）。
- `pkg/agent/engine.go doExecuteToolStep`：feature-detect `TypedToolExecutor`，成功时把 typed result 挂上 `StepCompleteData.Result`（serial + parallel 两路共用此函数，全覆盖）。

### 2. 面板构造器重写 `pkg/api/graph/unified_qa_panels.go`

- 删尽「猜字符串」逻辑（旧 `extractEntityList`/`rawToJSONString`/`firstString` 等）。
- type-switch 6 类具体类型：`[]EntitySummary` / `[]PackageSummary` / `[]CallerInfo` / `[]ImplementorInfo` / `[]InterfaceInfo` / `*CypherQueryResult`。
- sources：每类 → QASource（id/qn/name|file 去重）。
- entity id：从 typed 结果真实 elementId 收集。
- graph nodes：实体结果造节点 + cypher 行挖 `_labels` 节点。
- **graph edges**：≥2 entity id 时调注入的 `subgraph` fetcher（`GetSubgraphByEntityIDs`），把边 + 缺失节点折进面板。
- cypher 表：`*CypherQueryResult` → done 的 cypher/columns/rows/total_rows。
- **pipeline**：累积每真实 act step（`工具: X` / tool / duration_ms）+ 综合 step，session_done 合成并附 GetSession 的 token usage。

### 3. relay 接线 `pkg/api/graph/unified_qa.go`

- `relayUnifiedQAEvents` / `translateUnifiedEvent` 加 `projectID` / `sessionID` 参数。
- 注入 `panels.subgraph = func(ids) { neo4jClient.GetSubgraphByEntityIDs(ctx, projectID, ids) }`。
- session_done 先 emit `pipeline`（GetSession 取 token/duration），再 emit `done`。
- `cypherFromArgs` 替代旧 `rawToJSONString`，从 tool_use args 取 cypher 串。

### 4. 单测重写

`unified_qa_panels_test.go` / `unified_qa_test.go` 改用真实 `neo4jclient.*` typed 输入；7 个面板测 + 5 个 translate 测全过。

## 闭环验收

- `go build ./...` / `go vet` / `go test ./pkg/api/graph/... ./pkg/agent/...` 全绿。
- wire 兼容性：`Result` 是 `json:"-"`，实测不可序列化值也被排除，SSE 字节不变 → draw/cody/generic agent SSE 零影响。
- 核心统一契约（conversation/delta/tool_*/done/error/memory）未动；仍在 `UNIFIED_QA_ENABLED` flag 后。前端未动。

## 零功能损失结论

sources / cypher 表 / graph nodes / **graph edges（GetSubgraphByEntityIDs 等价迁移）** / **pipeline（真实 step 合成 + usage）** 五项逐项对等，且 graph 用真实 elementId 比旧 name-based 更准。重写非补丁、非降级。

## 已知约束

- 未做 live/docker 验证（约束明令禁止）；症状级 live 验收留待后续在隔离栈做。
- QA 工具白名单含额外工具（get_call_path / get_call_hotspots 等），其 typed 形状旧路同样未上面板，本次按任务列举的全集对等，未扩面（标准重构，不 gold-plate）。
