package graphtest

import "github.com/quboliu/code-scalpel/backend/pkg/ircontract"

// canonical 关系名集合的单一实现已下沉到 pkg/ircontract；这里保留薄委托以维持
// graphtest 既有 API（被 graph.go 的 AssertRelationsCanonical 与既有测试消费）。

// CanonicalRelationTypes 返回所有合法关系名集合（委托 ircontract）。
func CanonicalRelationTypes() map[string]struct{} { return ircontract.CanonicalRelationTypes() }

// IsCanonicalRelation 报告关系名是否在 canonical 集合内（委托 ircontract）。
func IsCanonicalRelation(rel string) bool { return ircontract.IsCanonicalRelation(rel) }
