# 01 需求分析

## 背景

IR（中间表示）写入链路的权威 schema 是 `proto/ir/v1/analysis.proto`（NodeType/EdgeType
enum），写入扼喉点在 `pkg/graph/neo4j/writer.go`。当前写入前的校验逻辑散落在多处：
节点类型校验重复出现在 `upsertNodes`（增量路径）与 `WriteNodes`（全量路径）两个循环里；
边校验集中在 `validateEdgeVocabulary`。本任务收口几个 IR 链路的"卫生缺口"。

同时怀疑 `pkg/ir` 包为死代码，需复核后决定是否删除。

## 目标

1. **A 收口校验缝**：把当前**已在执行**的 fail-closed 节点校验收敛为单一入口函数
   `validateIR`，在分阶段写入前调用。要求与收口前**完全等价**——强制集合不增不减，
   孤边静默 DROP 语义保持。
2. **B 删 pkg/ir 死码**：仅当复核确认其为死码且唯一 importer 可无损处理时才删。
3. **C 新强制（warn-only）**：node-ID 同结果内去重检测，以及可能的基数校验启用。
   因无法在 worktree 跑 live docker 栈做真实 ingest 验证，一律实现为 **warn-only**
   （log + metric），不 fail-closed，待 host 在 live 栈症状级验证后再决定升级。

## 非目标

- 不在本任务把任何"当前未强制"的校验顺手升级为 fail-closed。
- 不改动 edge 校验 `validateEdgeVocabulary` 的清洗语义（orphan/cardinality/domain-range）。
- 不重构 legacy CLI 的功能行为。

## 用户故事

- 作为维护者，我希望写入路径的 fail-closed 校验有单一、可测试的入口，便于审计"到底
  强制了什么"，而不必在两个 writer 函数里各读一遍。
- 作为 host，我希望对"重复 node id"先有可观测信号（metric + 日志），在 live 栈确认
  无误后再决定是否硬拦截，避免误拒合法样例。

## 输入输出

- 输入：`*irv1.AnalysisResult`。
- 输出：写入前的 fail-closed 校验结果（error 或 nil）+ warn-only 观测信号。

## 影响范围

- `pkg/graph/neo4j/writer.go`（写入入口）、新增 `pkg/graph/neo4j/validate_ir.go`。
- `pkg/metrics/graph.go`（新增 warn-only metric）。
- 测试：`pkg/graph/neo4j/validate_ir_test.go`。

## 约束

- 严守"重构不丢功能、对等才 cutover、存疑新强制不默认上线"。
- 禁止在 worktree 跑 docker compose / live 栈。

## 风险

- 把 `validateEdgeVocabulary`（带变异）误前移会改变行为 → 设计上明确不前移。
- node-ID 去重若误判合法样例 → 用 warn-only 规避。

## 验收

- `go build ./...` 通过；`pkg/graph/neo4j` / `pkg/metrics` 单测通过。
- 收口前后节点校验"接受/拒绝集合"逐类型等价（单测证明）。
- 重复 id 被检测、metric +N，但不返回 error（单测证明）。
