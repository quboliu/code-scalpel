# 03 方案设计

## A 收口校验缝（纯等价重构）

### 最终方案

新增 `pkg/graph/neo4j/validate_ir.go`：

- `func validateIR(result *irv1.AnalysisResult) error`：写入路径单一 fail-closed 入口，
  只承载**非变异、位置无关**的 node-type 校验（`ValidateNodeType` + `nodeTypeToLabel`
  映射），错误信息沿用收口前（`invalid node type for node_id=%s` / `writer: %w`）。
  末尾调用 warn-only 的 `checkDuplicateNodeIDs`（C 项）。
- 在 `WriteIRWithProgress` 与 `WriteIRIncremental` 进入分阶段写入前各调用一次。
- 从 `upsertNodes` / `WriteNodes` 节点循环中移除重复的 `ValidateNodeType`（保留
  `nodeTypeToLabel`，因为它仍需为分组计算 label，且对直接调用方仍是防御性 fail-closed）。

### 为什么不把 `validateEdgeVocabulary` 也收进 `validateIR`

它带变异（emit external stub 节点 / drop 边）且位置敏感：stub 节点目前在节点写入**之后**
才被追加到 `result.Nodes`，因此实际不会被写库（边在 Neo4j 层 MATCH 不到 target 而静默不
建）。若前移到写入前，stub 会被真正写入、原本静默丢弃的边会存活 → 行为变更。故**保持原位**
不动，孤边静默 DROP 语义不变。`validateIR` 仅作 node gate，edge fail-closed
（`ValidateBatchOutDegree`）仍留在 edge 阶段。

### 等价性论证

- 节点：接受/拒绝集合逐类型一致（02 枚举覆盖核对 + 单测
  `TestValidateIR_EquivalentToScatteredNodeGate`）。
- 边：完全未改，零行为变化。
- **唯一刻意的顺序变化**（需 host 知悉、非强制集合变更）：`WriteIRWithProgress` 把
  `validateIR` 放在 `ClearProject` **之前**。收口前是先 `ClearProject` 再在 `WriteNodes`
  校验——非法输入会先清空 project 再报错（数据丢失 footgun）。收口后非法输入在任何破坏性
  清理前就 fail-fast。**强制集合不变**（同样的输入被拒），只是更安全。增量路径
  `WriteIRIncremental` 用 MERGE 无破坏性前置步骤，纯等价。

## B 删 pkg/ir 死码

**不做。** 第 0 步复核证伪"死码"前提：`pkg/ir` 经 legacy CLI（用户可用的默认/兜底路径）
活跃使用，`java_converter.go` 含独有逻辑。按任务纪律"绝不为删码砍用户可用功能"，放弃删除。
（备选"把 legacy CLI 改接各 analyzer 真实 ToIR 路径后再删"被否：Java 侧需把 java_converter
的独有转换逻辑搬到别处，纯属为删而搬的高风险 churn，且无 live 栈验证，不值当。）

## C 新强制（warn-only）

- 新增 metric `codescalpel_graph_duplicate_node_ids_total`（Counter）。
- `checkDuplicateNodeIDs(result)`：统计同结果内重复 node id（按 distinct id 计），
  每个重复 id 打 `slog.Warn`，并 `metrics.GraphDuplicateNodeIDsTotal.Add(distinctDup)`，
  **不返回 error**。代码注释明确标注"待 host live 栈真实样例 ingest 验证无误后再升级
  fail-closed"。
- "启用基数校验"：经第 0 步证实 `ValidateBatchOutDegree` 已在生产路径强制，基数已被
  dedup + 该校验守住，无需新增；故 C 实际只落 node-ID 去重一项。

## 实施切片

1. metric 新增（graph.go）。
2. `validate_ir.go`（validateIR + checkDuplicateNodeIDs）。
3. writer.go 接入 + 移除重复 node 校验。
4. 单测（等价 + warn-only）。
5. build/test/CLI 冒烟 + 文档。

## 兼容性 / 回滚

- 公共 API 签名无变化（`WriteIR`/`WriteIRIncremental`/`WriteNodes`/`WriteEdges` 不变）。
- 回滚：删除 `validate_ir.go`、还原 writer.go 三处编辑、还原 graph.go metric 与 go.mod
  testutil 间接依赖即可。

## 验证方案

见 04。
