package graphtest

import (
	neo4jvocab "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// CanonicalRelationTypes 返回所有合法 Neo4j 关系名集合。
//
// 从 proto EdgeType 动态派生（不硬编码 N 项清单）——proto 新增边类型时自动纳入，
// 避免「测试里写死 17/34 项、proto 演进后悄悄漂移」。
// 用于断言「图谱中出现的 relation_type 必须 ⊆ 此集合」。
func CanonicalRelationTypes() map[string]struct{} {
	types := make(map[string]struct{}, len(irv1.EdgeType_name))
	for raw, name := range irv1.EdgeType_name {
		if raw == 0 || name == "EDGE_TYPE_UNSPECIFIED" {
			continue
		}
		rel := neo4jvocab.RelationName(irv1.EdgeType(raw))
		if rel == "" {
			continue
		}
		types[rel] = struct{}{}
	}
	return types
}

// IsCanonicalRelation 报告关系名是否在 canonical 集合内。
func IsCanonicalRelation(rel string) bool {
	_, ok := CanonicalRelationTypes()[rel]
	return ok
}
