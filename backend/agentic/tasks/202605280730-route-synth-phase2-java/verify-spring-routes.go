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
		panic("usage: verify-spring-routes <analysis-result.bin>")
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
	actual := map[string]bool{}
	for _, edge := range result.GetEdges() {
		props := edge.GetProperties()
		path := props["route_path"]
		if path == "" {
			continue
		}
		if edge.GetType() != irv1.EdgeType_EDGE_TYPE_REFERENCES {
			panic(fmt.Sprintf("route edge has wrong type: %s", edge.GetType()))
		}
		if props["cpg_inferred"] != "spring.route" {
			panic(fmt.Sprintf("route edge has wrong cpg_inferred: %s", props["cpg_inferred"]))
		}
		target := nodesByID[edge.GetTargetId()]
		if target == nil {
			panic(fmt.Sprintf("route edge target missing: %s", edge.GetTargetId()))
		}
		if target.GetType() != irv1.NodeType_NODE_TYPE_METHOD {
			panic(fmt.Sprintf("route edge target is not method: %s %s", target.GetName(), target.GetType()))
		}
		source := nodesByID[edge.GetSourceId()]
		sourceName := "<missing>"
		if source != nil {
			sourceName = source.GetQualifiedName()
		}
		line := fmt.Sprintf("%s %s -> %s (%s) source=%s",
			props["route_method"], path, target.GetName(), target.GetQualifiedName(), sourceName)
		lines = append(lines, line)
		actual[props["route_method"]+" "+path+" -> "+target.GetName()] = true
	}
	sort.Strings(lines)
	fmt.Printf("language=%s nodes=%d edges=%d route_edges=%d\n",
		result.GetLanguage(), len(result.GetNodes()), len(result.GetEdges()), len(lines))
	for _, line := range lines {
		fmt.Println(line)
	}
	expected := []string{
		"GET /api/inventory/{sku} -> show",
		"POST /api/inventory/items -> create",
		"GET /api/inventory/search -> search",
		"GET /api/inventory/lookup -> search",
		"POST /api/inventory/search -> search",
		"POST /api/inventory/lookup -> search",
		"GET /owners/{ownerId}/pets/{petId}/edit -> editForm",
		"POST /owners/{ownerId}/pets/{petId}/edit -> update",
	}
	for _, want := range expected {
		if !actual[want] {
			panic(fmt.Sprintf("missing route edge: %s", want))
		}
	}
	if len(lines) != len(expected) {
		panic(fmt.Sprintf("expected %d route edges, got %d", len(expected), len(lines)))
	}
}
