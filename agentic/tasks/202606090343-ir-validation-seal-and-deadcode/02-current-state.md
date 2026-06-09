# 02 现状分析（含第 0 步复核结论）

第 0 步要求"动手前复核每一条前提，存伪即停手"。以下逐条给出 真/假 + 一手证据。

## 前提复核结论

### 前提 1：`pkg/ir` 是死代码，唯一 importer 是 `cmd/cli/legacy_analysis.go`

**部分真、关键结论为假（pkg/ir 非死码）。**

- 唯一 importer 确为 `cmd/cli/legacy_analysis.go`：
  `grep -rn "code-scalpel/pkg/ir" --include="*.go" .` 仅命中
  `cmd/cli/legacy_analysis.go:12`。（真）
- 但 legacy CLI **仍对用户可用**，不是死命令：`cmd/cli/main.go:25-50` 的 `run()`
  里，**无参数**（line 27）、**以 `-` 开头的 flag 参数**（line 52-54
  `isLegacyAnalysisInvocation`）、**任何非已注册子命令**（line 56-57）都会路由到
  `runLegacyAnalysisCLI`。即 legacy 分析是 CLI 的默认/兜底路径。
- 运行时证据：`go run ./cmd/cli -lang=go -dir=. -pattern=./pkg/ir/... -format=ir`
  正常产出 IR 摘要（Total Nodes 26572 / Edges 364312），该路径经
  `legacy_analysis.go:122 ir.NewGoConverter(...).ToIR(...)` 真正调用了 `pkg/ir`。
- `pkg/ir` 内部：`go_converter.go` 薄封装委托 `golang.ToIR`；但 `java_converter.go`
  含**独有的、非委托的**完整转换逻辑（package/class/method/interface/callgraph →
  IR）。删除 `pkg/ir` 会破坏 legacy CLI 的 `-format=ir/-format=ir-json` 输出（尤其
  Java），属砍用户可用功能。

→ **结论：`pkg/ir` 非死码，不删（B 不做）。** 详见 03/05。

### 前提 2：部分校验定义了但未在写入路径执行；尤其 `ValidateBatchOutDegree` 未被实际调用

**假。`ValidateBatchOutDegree` 在生产写入路径被调用。**

- `grep -rn "ValidateBatchOutDegree"` 命中生产代码 `writer.go:749`
  （在 `validateEdgeVocabulary` 末尾），以及 `writer_e2e_test.go:207`（integration test）。
- 调用链：`WriteIR/WriteIRWithProgress → WriteEdges:551 validateEdgeVocabulary` 以及
  `WriteIRIncremental → recreateEdges:215 validateEdgeVocabulary`，二者内部都会执行到
  `ValidateBatchOutDegree`。
- 注意：它跑在**已清洗**的边集上（先经过 line 692 strong-self-loop drop、line 720-737
  cardinality dedup），所以其 self-loop / 出度分支在生产期基本不会再触发；但
  "无 SHACL constraint 的边类型"分支（`vocab_constraint.go:203`）仍是真实 fail-closed。

→ 该校验**已在执行**，不是死定义。因此 C 里"启用基数校验"基本无的放矢（基数已被
   dedup + ValidateBatchOutDegree 守住），C 实际只剩 node-ID 去重一项。

### 前提 3：写入前没有对同一 AnalysisResult 内的 node-ID 做去重校验

**真。**

- `upsertNodes`（writer.go）按 label 分组 append，无 id 去重；MERGE `(id, project_id)`
  会把同批重复 id 静默合并（`n += row`，后写覆盖）。
- `WriteNodes` 同样无去重；CREATE 会把重复 id 写成多个同 id 节点。

→ 确实缺口，按 C 实现为 warn-only 检测。

## 写入路径"当前真正在执行的 fail-closed 校验"清单（收口基线）

| 位置 | 校验 | 是否 fail-closed | 是否变异 result |
| --- | --- | --- | --- |
| upsertNodes:118 / WriteNodes:484 | `ValidateNodeType` | 是 | 否 |
| upsertNodes:121 / WriteNodes:487 | `nodeTypeToLabel` 映射 | 是 | 否 |
| recreateEdges:215 / WriteEdges:551 | `validateEdgeVocabulary` | 仅 `ValidateBatchOutDegree` 那一处 fail-closed | **是**（emit stub 节点、drop orphan/cardinality/domain-range 边） |

关键：node 校验是**非变异、位置无关**的，可安全收口前移；edge 校验 `validateEdgeVocabulary`
**带变异且位置敏感**（emit stub 节点在节点写入之后才追加，前移会让 stub 被写入、被丢边
存活），**不可前移**。

## 枚举覆盖核对

`proto/ir/v1` 的 NodeType 白名单（排除 UNSPECIFIED）恰为 18 个，`nodeTypeToLabel` 也正好
映射这 18 个 → `ValidateNodeType` 接受集合 == `nodeTypeToLabel` 可映射集合。故任一非法类型
两条都拒，收口时即使只保留其一也不丢强制（实际两条都进 `validateIR`）。
