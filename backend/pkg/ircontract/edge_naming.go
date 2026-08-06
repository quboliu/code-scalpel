package ircontract

import (
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// compatibilityRelationNames 保留短名兼容映射（ADR-0001 方案 A：短名兼容映射）。
var compatibilityRelationNames = map[irv1.EdgeType]string{
	irv1.EdgeType_EDGE_TYPE_CFG_TRUE_BRANCH:  "CFG_TRUE",
	irv1.EdgeType_EDGE_TYPE_CFG_FALSE_BRANCH: "CFG_FALSE",
}

func RelationName(edgeType irv1.EdgeType) string {
	if shortName, ok := compatibilityRelationNames[edgeType]; ok {
		return shortName
	}

	edgeTypeName, ok := irv1.EdgeType_name[int32(edgeType)]
	if !ok {
		return ""
	}
	return strings.TrimPrefix(edgeTypeName, "EDGE_TYPE_")
}
