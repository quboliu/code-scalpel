# 04-verification（Step 2 子切片）：QA 统一路面板构造器类型安全重写

## 构建 / 静态检查

| 命令 | 结果 |
| --- | --- |
| `go build ./...` | 通过（无输出） |
| `go vet ./pkg/api/graph/... ./pkg/agent/...` | 通过（无输出） |
| `gofmt -l <改动文件>` | 全部已格式化（exit 0） |

## 单测

| 命令 | 结果 |
| --- | --- |
| `go test ./pkg/api/graph/...` | ok 0.011s |
| `go test ./pkg/agent/...`（动了 broadcaster/StepCompleteData/executor/engine，跑全包） | 4 个子包全 ok |

新增 / 重写单测（用真实 `neo4jclient.*` 类型作 `StepCompleteData.Result`，非合成 JSON）：

- `TestPanelSearchEntitiesBackfillsSources` — `[]EntitySummary` → sources，跨步去重（3 条）。
- `TestPanelListPackagesBackfillsSources` — `[]PackageSummary` → Package sources。
- `TestPanelGetCallersBackfillsSourcesAndNodes` — `[]CallerInfo` → sources + graph nodes。
- `TestPanelEdgesViaSubgraphFetcher` — ≥2 entity id 时调注入的 subgraph fetcher（等价 `GetSubgraphByEntityIDs`），CALLS 边折进 graph 面板。
- `TestPanelExecuteCypherBackfillsCypherAndGraph` — `*CypherQueryResult` → graph nodes（挖 `_labels` 行）+ done 的 cypher/columns/total_rows。
- `TestPanelPipelineSynthesizedFromSteps` — 2 真实 tool step + 1 synthesis step 合成 pipeline。
- `TestPanelFailedStepEmitsNoSourcesButRecordsPipeline` — 失败步不出 sources/graph 但进执行链。

## wire 兼容性证据（零破坏）

独立验证 `Result any` 的 `json:"-"` 标签：构造含 `Result: make(chan int)`（不可序列化）的结构 `json.Marshal`，输出 `{"tool_name":"x","output":"o"}`——`Result` 被完全排除，wire 字节与改动前一致。故 `pkg/api/agent/handler.go:274` 等所有 `Event.Data` 序列化路径（draw/cody/generic agent SSE）不受影响。

## 未做（按约束）

- 绝不 docker/live：未跑 live 部署验证（约束明令禁止）。
- 前端未动。

## 零功能损失逐项确认（对标旧 RAG 路）

| 面板能力 | 旧路来源 | 新统一路 | 状态 |
| --- | --- | --- | --- |
| sources（retrieval） | RAG retriever / QAResponse.Sources | type-switch 6 类实体 typed 结果 → QASource | 对等（覆盖任务列举全集） |
| cypher 表（done） | RAG/cypher-only ExecuteCypherQuery | `*CypherQueryResult` → cypher/columns/rows/total_rows | 对等 |
| graph nodes | enrich GetSubgraphByNames | 实体 typed 结果 + cypher 行挖节点 | 对等且更准（真实 elementId） |
| graph edges | GetSubgraphByNames 子图边 | `GetSubgraphByEntityIDs`（真实 elementId）子图边 | 对等迁移（任务点名要求） |
| pipeline（执行链） | 每工具一 PipelineStep + 综合 + usage | 每真实 step 合成 + 综合 + GetSession token usage | 对等 |

> 注：旧 streaming 路（`AskQuestionStream`）实际未发 graph/cypher（不调 enrich），故新路能力 ≥ 旧 streaming 路。本次以「工具结果直出三面板 + GetSubgraphByEntityIDs 补边 + 真实 step 合成 pipeline」达成零损失对等，非降级。
