package neo4j

import (
	"fmt"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// BenchmarkCoerceProperties measures property type coercion (called per node).
func BenchmarkCoerceProperties(b *testing.B) {
	props := map[string]any{
		"method_count": "42",
		"exported":     "true",
		"name":         "TestFunction",
		"file":         "/path/to/file.go",
		"complexity":   "7",
		"field_count":  "3",
		"is_test":      "false",
	}
	b.ReportAllocs()
	for b.Loop() {
		// Copy to avoid mutation across iterations
		cp := make(map[string]any, len(props))
		for k, v := range props {
			cp[k] = v
		}
		coerceProperties(cp)
	}
}

// BenchmarkNodeGrouping measures node grouping by label for batch writes.
func BenchmarkNodeGrouping(b *testing.B) {
	for _, size := range []int{100, 500, 1000, 5000} {
		b.Run(fmt.Sprintf("nodes_%d", size), func(b *testing.B) {
			nodes := generateTestNodes(size)
			b.ResetTimer()
			b.ReportAllocs()
			for b.Loop() {
				grouped := make(map[string][]map[string]any)
				for _, node := range nodes {
					label, err := nodeTypeToLabel(node.GetType())
					if err != nil {
						b.Fatalf("writer: %v", err)
					}
					props := map[string]any{
						"id":             node.GetId(),
						"name":           node.GetName(),
						"qualified_name": node.GetQualifiedName(),
						"project_id":     "bench-project",
					}
					for k, v := range node.GetProperties() {
						props[k] = v
					}
					coerceProperties(props)
					grouped[label] = append(grouped[label], props)
				}
			}
		})
	}
}

// BenchmarkComputeContentHash measures SHA256-based content hashing.
func BenchmarkComputeContentHash(b *testing.B) {
	node := &irv1.Node{
		Id:            "func:main.HandleRequest",
		Name:          "HandleRequest",
		QualifiedName: "main.HandleRequest",
		Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
		Properties: map[string]string{
			"exported":     "true",
			"method_count": "5",
			"signature":    "func(ctx context.Context, req *Request) (*Response, error)",
		},
	}
	b.ReportAllocs()
	for b.Loop() {
		_ = ComputeContentHash(node)
	}
}

// BenchmarkBatchCount measures batch counting (should be trivially fast/inlined).
func BenchmarkBatchCount(b *testing.B) {
	b.ReportAllocs()
	for b.Loop() {
		_ = batchCount(4999, nodeBatchSize)
	}
}

// generateTestNodes creates N test IR nodes with mixed types.
func generateTestNodes(n int) []*irv1.Node {
	types := []irv1.NodeType{
		irv1.NodeType_NODE_TYPE_PACKAGE,
		irv1.NodeType_NODE_TYPE_FUNCTION,
		irv1.NodeType_NODE_TYPE_STRUCT,
		irv1.NodeType_NODE_TYPE_METHOD,
		irv1.NodeType_NODE_TYPE_INTERFACE,
	}
	nodes := make([]*irv1.Node, n)
	for i := range n {
		nodes[i] = &irv1.Node{
			Id:            fmt.Sprintf("node_%d", i),
			Name:          fmt.Sprintf("Entity%d", i),
			QualifiedName: fmt.Sprintf("pkg.Entity%d", i),
			Type:          types[i%len(types)],
			Properties: map[string]string{
				"exported":     fmt.Sprintf("%v", i%2 == 0),
				"method_count": fmt.Sprintf("%d", i%20),
				"file":         fmt.Sprintf("file_%d.go", i%10),
			},
		}
	}
	return nodes
}
