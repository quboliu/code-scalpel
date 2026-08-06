package ircontract

import irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"

// IsStrongEdge 报告该边类型是否属于「强边」（CONTAINS/DEFINES/IMPLEMENTS 等结构边，
// 自环无语义意义）。供写入路径在清洗阶段判定 strong-edge 自环并丢弃。
// 词表 edgeConstraints 内部 map 保持私有；外部按问题提问。
func IsStrongEdge(edge irv1.EdgeType) bool {
	c, ok := edgeConstraints[edge]
	return ok && c.StrongEdge
}

// EdgeTargetTypes 返回该边按词表 domain/range 允许的目标 NodeType 列表（未知返回 nil）。
// 供写入路径为 orphan 边挑 stub 目标类型。
func EdgeTargetTypes(edge irv1.EdgeType) []irv1.NodeType {
	c, ok := edgeConstraints[edge]
	if !ok {
		return nil
	}
	return c.Targets
}
