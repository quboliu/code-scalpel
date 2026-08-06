# 03 方案设计

- **task-id**：202607060059-ircontract-invariant-tests
- **分工**：测试计划 Claude 定；protobuf fixture + 断言派 codex；组长 review 每条规则真被触发。

## 依据

`Violation{Rule string, Detail string}`；`CheckIRInvariants(ar *irv1.AnalysisResult) []Violation`（8 规则）；irv1 = proto/ir/v1（Node{Id,Name,Type}、Edge{SourceId,TargetId,Type}、AnalysisResult{Nodes,Edges}）。

## 测试计划（invariants_test.go）

helper：构造合法 IR（若干 unique 非空 id + 合法 NodeType 节点；合法 Edge 引用已声明节点 + 合法 vocab endpoint），作为「良构基线」——断 CheckIRInvariants 返回 0 违反。

每条规则「只违反它」用例（从良构基线派生，改一处，断返回的 Violation 含对应 Rule）：
- **non_nil**：nil AnalysisResult（返回单条 non_nil）；Nodes 含 nil；Edges 含 nil；
- **node_id_nonempty**：一个节点 Id="";
- **valid_node_type**：一个节点 Type=UNSPECIFIED（或非白名单）；
- **unique_node_id**：两节点同 Id；
- **valid_edge_type**：一条边 Type=UNSPECIFIED；
- **no_dangling_edge**：边 SourceId/TargetId 引用未声明节点（各一例）；
- **edge_vocab**：边 endpoint 类型组合非法（用一对 vocab domain/range 不允许的 NodeType）；
- **out_degree**：违反出度基数（用 to-one 边给同 source 两条，或 IsSourceOutDegreeStrictOne 的边违反）——参照 vocab_constraint_test 已有的 out-degree 构造方式。

DuplicateNodeIDs：无重复→空；有重复→返回重复 id。
FormatViolations：多条 Violation → 含各 Rule 的可读串（断非空 + 含 Rule 名）。

## 兼容/回滚

- 纯新增测试；回滚删文件。

## 验证

1. `go test ./pkg/ircontract/ -cover -count=1` vs 51.3% 上升、全绿；
2. 组长 review：每条规则用例断 `含 Rule=="<该规则>"`（非仅 len(violations)>0），良构基线断 0 违反。
