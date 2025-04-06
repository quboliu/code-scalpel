package goscalpel

// NodeTypeStats 表示节点类型统计信息
type NodeTypeStats struct {
	Count      int     `json:"count"`
	Percentage float64 `json:"percentage"`
}

// NodeStatistics 表示节点统计信息
type NodeStatistics struct {
	TotalNodes int                      `json:"total_nodes"`
	TypeStats  map[string]NodeTypeStats `json:"type_stats"`
}
