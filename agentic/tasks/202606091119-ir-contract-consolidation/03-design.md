# 03 设计 — 方案 B（一步到位，用户拍板）

新建生产包 `pkg/ircontract`（IR 良构契约），承载：
- 移入的 vocab 原子：ValidateNodeType/ValidateEdgeType/ValidateEdgeWithEndpoints/
  ValidateBatchOutDegree/RelationName/IsSourceOutDegreeStrictOne（+ 嵌入 YAML）。
- 新增 accessor：IsStrongEdge / EdgeTargetTypes（写路径提问，词表 map 保持私有）。
- 单一检测：CheckIRInvariants（组合）+ DuplicateNodeIDs（单一 dup 检测）+ Violation +
  CanonicalRelationTypes（动态派生）。

消费者：
- pkg/graph/neo4j：validateIR 用 ircontract.ValidateNodeType + DuplicateNodeIDs；writer.go
  edge 阶段用 IsStrongEdge/IsSourceOutDegreeStrictOne/EdgeTargetTypes/ValidateEdgeWithEndpoints/
  ValidateBatchOutDegree。nodeTypeToLabel/edgeTypeToRelType 留 neo4j（storage 专属，后者改调 ircontract.RelationName）。
- tests/graphtest：invariants.go/canonical.go 退化为薄委托（保持公共 API）。
- cmd/ir-inspect / scripts/migrate_v1.1_vocab：改调 ircontract。

环检查：ircontract 只 import proto+yaml；neo4j→ircontract、graphtest→ircontract、其它→ircontract，**无环**（build 实证）。
回滚：git revert（无 schema/数据变更）。
