package main

import (
	"fmt"
	"os"
	"sort"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/proto"
)

func main() {
	if len(os.Args) != 2 {
		panic("usage: verify-fastapi-routes <analysis-result.bin>")
	}
	data, err := os.ReadFile(os.Args[1])
	if err != nil {
		panic(err)
	}
	var result irv1.AnalysisResult
	if err := proto.Unmarshal(data, &result); err != nil {
		panic(err)
	}
	nodesByID := map[string]*irv1.Node{}
	for _, node := range result.GetNodes() {
		nodesByID[node.GetId()] = node
	}
	lines := []string{}
	for _, edge := range result.GetEdges() {
		props := edge.GetProperties()
		path := props["route_path"]
		if path == "" {
			continue
		}
		if edge.GetType() != irv1.EdgeType_EDGE_TYPE_REFERENCES {
			panic(fmt.Sprintf("route edge has wrong type: %s", edge.GetType()))
		}
		target := nodesByID[edge.GetTargetId()]
		if target == nil {
			panic(fmt.Sprintf("route edge target missing: %s", edge.GetTargetId()))
		}
		if target.GetType() != irv1.NodeType_NODE_TYPE_FUNCTION && target.GetType() != irv1.NodeType_NODE_TYPE_METHOD {
			panic(fmt.Sprintf("route edge target is not handler: %s %s", target.GetName(), target.GetType()))
		}
		source := nodesByID[edge.GetSourceId()]
		sourceName := "<missing>"
		if source != nil {
			sourceName = source.GetQualifiedName()
		}
		lines = append(lines, fmt.Sprintf("%s %s -> %s (%s) source=%s",
			props["route_method"], path, target.GetName(), target.GetQualifiedName(), sourceName))
	}
	sort.Strings(lines)
	fmt.Printf("language=%s nodes=%d edges=%d route_edges=%d\n",
		result.GetLanguage(), len(result.GetNodes()), len(result.GetEdges()), len(lines))
	for _, line := range lines {
		fmt.Println(line)
	}
	if len(lines) != 5 {
		panic(fmt.Sprintf("expected 5 route edges, got %d", len(lines)))
	}
}
