# 01 需求分析

- **task-id**：202607060059-ircontract-invariant-tests
- **级别**：A（补测试，图正确性护栏；不改生产代码）
- **来源**：路线图 **P0-5**；`pkg/ircontract` 51.3% —— 核心 `CheckIRInvariants`（8 条 IR 良构不变量复合门）未测。

## 背景

`CheckIRInvariants` 是「每条边都是事实」护城河的守门员——被 Neo4j 写入门（validateIR）与测试契约库（tests/graphtest）**共用同一检测**（评审 IR 良构契约单一来源）。现有测试只覆盖 vocab_validator / vocab_constraint 的原子校验，8 条复合不变量（non_nil / node_id_nonempty / unique_node_id / valid_node_type / valid_edge_type / no_dangling_edge / edge_vocab / out_degree）及 DuplicateNodeIDs / FormatViolations 无测试。这是图谱正确性的地基，必须有护栏。

## 目标

覆盖 CheckIRInvariants 每条不变量：良构 IR 无违反；每条规则各造「只违反它」的 fixture，断出对应 Violation.Rule；覆盖 DuplicateNodeIDs、FormatViolations。

## 非目标

- 不改生产（契约逻辑已就绪）；若揭出契约 bug 另开任务；
- accessors（IsStrongEdge/EdgeTargetTypes/canonical）顺带覆盖即可，非重点。

## 影响范围

- 新增 `pkg/ircontract/invariants_test.go`。无生产变更。

## 验收标准

1. 良构 IR → CheckIRInvariants 返回空；8 条规则各有「只违反它」用例断 Rule 命中；DuplicateNodeIDs/FormatViolations 覆盖；
2. `go test ./pkg/ircontract/ -cover` 较 51.3% 上升、全绿；断言强（断具体 Rule，非仅 len>0）。
