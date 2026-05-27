// ir-inspect: 读 IR proto 二进制文件，输出节点 / 边类型计数 + ADR validation 结果。
// 用法：
//
//	go run ./cmd/ir-inspect <ir.bin>
package main

import (
	"fmt"
	"os"
	"sort"

	neo4jvocab "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintf(os.Stderr, "usage: %s <ir.bin>\n", os.Args[0])
		os.Exit(2)
	}
	data, err := os.ReadFile(os.Args[1])
	if err != nil {
		fmt.Fprintf(os.Stderr, "read: %v\n", err)
		os.Exit(1)
	}
	result := &irv1.AnalysisResult{}
	if err := proto.Unmarshal(data, result); err != nil {
		fmt.Fprintf(os.Stderr, "unmarshal: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("project_id=%s language=%s analyzer=%s\n", result.GetProjectId(), result.GetLanguage(), result.GetAnalyzerVersion())
	fmt.Printf("nodes=%d edges=%d\n", len(result.GetNodes()), len(result.GetEdges()))

	nodesByType := map[string]int{}
	for _, n := range result.GetNodes() {
		nodesByType[n.GetType().String()]++
	}
	fmt.Println("\n# nodes_by_type")
	printSorted(nodesByType)

	edgesByType := map[string]int{}
	for _, e := range result.GetEdges() {
		edgesByType[e.GetType().String()]++
	}
	fmt.Printf("\n# edges_by_type (%d distinct types)\n", len(edgesByType))
	printSorted(edgesByType)

	// ADR validation pass
	nodeTypeByID := map[string]irv1.NodeType{}
	for _, n := range result.GetNodes() {
		nodeTypeByID[n.GetId()] = n.GetType()
	}
	endpointViolations := 0
	for _, e := range result.GetEdges() {
		src, srcOK := nodeTypeByID[e.GetSourceId()]
		dst, dstOK := nodeTypeByID[e.GetTargetId()]
		if !srcOK || !dstOK {
			continue // dangling endpoint will be caught by writer; skip here
		}
		if err := neo4jvocab.ValidateEdgeWithEndpoints(e.GetType(), src, dst); err != nil {
			endpointViolations++
		}
	}
	batchErr := neo4jvocab.ValidateBatchOutDegree(result.GetEdges())
	fmt.Printf("\n# ADR validation\n")
	fmt.Printf("endpoint_violations=%d\n", endpointViolations)
	if batchErr != nil {
		fmt.Printf("batch_out_degree_error=%v\n", batchErr)
	} else {
		fmt.Println("batch_out_degree_error=<nil>")
	}

	// Cross-language baseline 17 类
	baseline := []irv1.EdgeType{
		irv1.EdgeType_EDGE_TYPE_CONTAINS,
		irv1.EdgeType_EDGE_TYPE_DEFINES,
		irv1.EdgeType_EDGE_TYPE_DECLARES,
		irv1.EdgeType_EDGE_TYPE_CALLS,
		irv1.EdgeType_EDGE_TYPE_IMPORTS,
		irv1.EdgeType_EDGE_TYPE_IMPLEMENTS,
		irv1.EdgeType_EDGE_TYPE_EXTENDS,
		irv1.EdgeType_EDGE_TYPE_READS,
		irv1.EdgeType_EDGE_TYPE_WRITES,
		irv1.EdgeType_EDGE_TYPE_ACCEPTS,
		irv1.EdgeType_EDGE_TYPE_RETURNS,
		irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE,
		irv1.EdgeType_EDGE_TYPE_CFG_NEXT,
		irv1.EdgeType_EDGE_TYPE_CFG_TRUE_BRANCH,
		irv1.EdgeType_EDGE_TYPE_CFG_FALSE_BRANCH,
		irv1.EdgeType_EDGE_TYPE_REFERENCES,
		irv1.EdgeType_EDGE_TYPE_ALIASES,
	}
	got := 0
	miss := []string{}
	for _, et := range baseline {
		if edgesByType[et.String()] > 0 {
			got++
		} else {
			miss = append(miss, et.String())
		}
	}
	fmt.Printf("\n# baseline_coverage (跨语言 17 类)\n")
	fmt.Printf("hit=%d/17\n", got)
	if len(miss) > 0 {
		fmt.Printf("missing=%v\n", miss)
	}
}

func printSorted(m map[string]int) {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		fmt.Printf("  %s=%d\n", k, m[k])
	}
}
