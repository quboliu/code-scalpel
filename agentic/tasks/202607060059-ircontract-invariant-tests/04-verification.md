# 04 部署与验证

- **task-id**：202607060059-ircontract-invariant-tests

| 项 | 结果 |
| --- | --- |
| 生产代码改动 | **零**（只新增 invariants_test.go） |
| `go test ./pkg/ircontract/ -cover` | **51.3% → 79.0%**，全绿 |
| 8 不变量各有专属用例 | WellFormedBaseline(0 违反) + NonNil / NodeIDNonempty / ValidNodeType / UniqueNodeID / ValidEdgeType / NoDanglingEdge(source+target) / EdgeVocab / OutDegree + DuplicateNodeIDs + FormatViolations |

## 组长 review

- 良构基线（合法 TYPE_ALIAS→NAMED_TYPE 的 ALIASES 边 + 支撑节点）断 `assertNoViolations`（len==0）；
- 每条规则用例用 `assertHasRule(t, vs, "<规则名>")` 断**具体 Violation.Rule**（非仅 len>0）——强断言，精准锁定每条不变量；
- 覆盖护城河守门员（CheckIRInvariants 被 Neo4j 写入门 validateIR 与 tests/graphtest 契约共用）——「每条边都是事实」的地基有护栏了。
