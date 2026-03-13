package golang

import (
	"fmt"
	"strconv"
	"strings"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// ToIR converts a Go analysis result to the standard IR format.
func ToIR(result *AnalysisResult, version string) (*irv1.AnalysisResult, error) {
	if result == nil {
		return nil, fmt.Errorf("nil analysis result")
	}

	ir := &irv1.AnalysisResult{
		Language:        "go",
		AnalyzerVersion: version,
		AnalyzedAt:      timestamppb.New(time.Now()),
		Nodes:           make([]*irv1.Node, 0),
		Edges:           make([]*irv1.Edge, 0),
		Metrics:         &irv1.AnalysisMetrics{},
	}

	nodeByType := make(map[string]int64)
	edgeByType := make(map[string]int64)
	nodeIDMap := make(map[string]bool)
	pkgNodeByPath := make(map[string]string)
	funcNodeByKey := make(map[string]string)

	addNode := func(node *irv1.Node, typeKey string) {
		if nodeIDMap[node.Id] {
			return
		}
		ir.Nodes = append(ir.Nodes, node)
		nodeByType[typeKey]++
		nodeIDMap[node.Id] = true
	}

	addEdge := func(edge *irv1.Edge, typeKey string) {
		ir.Edges = append(ir.Edges, edge)
		edgeByType[typeKey]++
	}

	// Convert packages
	for _, pkg := range result.Packages {
		pkgNodeID := fmt.Sprintf("pkg:%s", pkg.PkgPath)
		addNode(&irv1.Node{
			Id:            pkgNodeID,
			Type:          irv1.NodeType_NODE_TYPE_PACKAGE,
			Name:          pkg.Name,
			QualifiedName: pkg.PkgPath,
			Properties:    map[string]string{"file_count": fmt.Sprintf("%d", len(pkg.Files))},
		}, "PACKAGE")
		pkgNodeByPath[pkg.PkgPath] = pkgNodeID

		// Convert structs
		for _, s := range pkg.Structs {
			structNodeID := fmt.Sprintf("struct:%s.%s", pkg.PkgPath, s.Name)
			addNode(&irv1.Node{
				Id:            structNodeID,
				Type:          irv1.NodeType_NODE_TYPE_STRUCT,
				Name:          s.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, s.Name),
				Location:      parseLocation(s.Position),
				Properties:    map[string]string{"method_count": fmt.Sprintf("%d", len(s.Methods))},
			}, "STRUCT")

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: structNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")

			for _, m := range s.Methods {
				methodNodeID := fmt.Sprintf("method:%s.%s.%s", pkg.PkgPath, s.Name, m.Name)
				addNode(&irv1.Node{
					Id:            methodNodeID,
					Type:          irv1.NodeType_NODE_TYPE_METHOD,
					Name:          m.Name,
					QualifiedName: fmt.Sprintf("(%s).%s", s.Name, m.Name),
					Location:      parseLocation(m.Position),
					Properties:    map[string]string{"signature": m.Signature},
				}, "METHOD")
				funcNodeByKey[funcKey(pkg.PkgPath, s.Name, m.Name)] = methodNodeID

				addEdge(&irv1.Edge{
					SourceId: structNodeID,
					TargetId: methodNodeID,
					Type:     irv1.EdgeType_EDGE_TYPE_DEFINES,
				}, "DEFINES")
			}

			// Convert struct fields
			for _, f := range s.Fields {
				fieldNodeID := fmt.Sprintf("field:%s.%s.%s", pkg.PkgPath, s.Name, f.Name)
				props := map[string]string{
					"type":     f.TypeName,
					"exported": fmt.Sprintf("%t", f.Exported),
				}
				if f.Tag != "" {
					props["tag"] = f.Tag
				}
				if f.Embedded {
					props["embedded"] = "true"
				}
				addNode(&irv1.Node{
					Id:            fieldNodeID,
					Type:          irv1.NodeType_NODE_TYPE_FIELD,
					Name:          f.Name,
					QualifiedName: fmt.Sprintf("%s.%s.%s", pkg.PkgPath, s.Name, f.Name),
					Location:      parseLocation(f.Position),
					Properties:    props,
				}, "FIELD")

				addEdge(&irv1.Edge{
					SourceId: structNodeID,
					TargetId: fieldNodeID,
					Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
				}, "CONTAINS")

				// Embedded fields generate an EMBEDS edge from struct to the embedded type
				if f.Embedded {
					embeddedTypeName := baseTypeName(f.TypeName)
					if embeddedTypeName != "" {
						// Try to find the embedded type node (struct or interface)
						for _, candidate := range []string{
							fmt.Sprintf("struct:%s.%s", pkg.PkgPath, embeddedTypeName),
							fmt.Sprintf("interface:%s.%s", pkg.PkgPath, embeddedTypeName),
						} {
							if nodeIDMap[candidate] {
								addEdge(&irv1.Edge{
									SourceId: structNodeID,
									TargetId: candidate,
									Type:     irv1.EdgeType_EDGE_TYPE_EMBEDS,
								}, "EMBEDS")
								break
							}
						}
					}
				}
			}
		}

		// Convert interfaces
		for _, iface := range pkg.Interfaces {
			ifaceNodeID := fmt.Sprintf("interface:%s.%s", pkg.PkgPath, iface.Name)
			addNode(&irv1.Node{
				Id:            ifaceNodeID,
				Type:          irv1.NodeType_NODE_TYPE_INTERFACE,
				Name:          iface.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, iface.Name),
				Location:      parseLocation(iface.Position),
			}, "INTERFACE")

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: ifaceNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")
		}

		// Convert functions
		for _, f := range pkg.Functions {
			funcNodeID := fmt.Sprintf("func:%s.%s", pkg.PkgPath, f.Name)
			addNode(&irv1.Node{
				Id:            funcNodeID,
				Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
				Name:          f.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, f.Name),
				Location:      parseLocation(f.Position),
				Properties:    map[string]string{"signature": f.Signature},
			}, "FUNCTION")
			funcNodeByKey[funcKey(pkg.PkgPath, "", f.Name)] = funcNodeID

			addEdge(&irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: funcNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			}, "CONTAINS")
		}
	}

	// Convert call graph edges
	if result.CallGraph != nil {
		cgNodeToTarget := make(map[int]string)
		for _, node := range result.CallGraph.Nodes {
			if node.Name == "" {
				continue
			}

			pkgPath := node.Package
			recv := baseTypeName(node.Receiver)
			key := funcKey(pkgPath, recv, node.Name)

			targetID, ok := funcNodeByKey[key]
			if !ok {
				if recv != "" {
					targetID = fmt.Sprintf("method:%s.%s.%s", pkgPath, recv, node.Name)
					addNode(&irv1.Node{
						Id:            targetID,
						Type:          irv1.NodeType_NODE_TYPE_METHOD,
						Name:          node.Name,
						QualifiedName: fmt.Sprintf("(%s).%s", recv, node.Name),
						Properties:    map[string]string{"receiver": recv},
					}, "METHOD")
				} else {
					targetID = fmt.Sprintf("func:%s.%s", pkgPath, node.Name)
					addNode(&irv1.Node{
						Id:            targetID,
						Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
						Name:          node.Name,
						QualifiedName: fmt.Sprintf("%s.%s", pkgPath, node.Name),
					}, "FUNCTION")
				}

				if pkgNodeID, ok := pkgNodeByPath[pkgPath]; ok {
					addEdge(&irv1.Edge{
						SourceId: pkgNodeID,
						TargetId: targetID,
						Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
					}, "CONTAINS")
				}

				funcNodeByKey[key] = targetID
			}

			cgNodeToTarget[node.ID] = targetID
		}

		for _, edge := range result.CallGraph.Edges {
			sourceID := cgNodeToTarget[edge.From]
			targetID := cgNodeToTarget[edge.To]
			if sourceID == "" || targetID == "" {
				continue
			}
			addEdge(&irv1.Edge{
				SourceId:   sourceID,
				TargetId:   targetID,
				Type:       irv1.EdgeType_EDGE_TYPE_CALLS,
				Properties: map[string]string{"position": edge.Position},
			}, "CALLS")
		}
	}

	ir.Metrics = &irv1.AnalysisMetrics{
		TotalNodes:  int64(len(ir.Nodes)),
		TotalEdges:  int64(len(ir.Edges)),
		TotalFiles:  int64(result.Statistics.NumPackages),
		NodesByType: nodeByType,
		EdgesByType: edgeByType,
	}

	return ir, nil
}

// parseLocation parses a Go position string (e.g., "file.go:10:5") into Location.
// The format produced by token.Position.String() is "filepath:line:column".
func parseLocation(pos string) *irv1.Location {
	if pos == "" {
		return nil
	}

	loc := &irv1.Location{}

	// Parse from right to left to handle colons in file paths (e.g. Windows paths).
	// token.Position.String() produces "file:line:column" or "file:line".

	// Try to extract the last numeric segment.
	var nums []int32
	remaining := pos
	for range 2 {
		i := strings.LastIndex(remaining, ":")
		if i <= 0 {
			break
		}
		n, err := strconv.Atoi(remaining[i+1:])
		if err != nil {
			break
		}
		nums = append(nums, int32(n))
		remaining = remaining[:i]
	}

	loc.FilePath = remaining
	switch len(nums) {
	case 2: // file:line:column — nums are [column, line] (parsed right-to-left)
		loc.StartLine = nums[1]
		loc.StartColumn = nums[0]
	case 1: // file:line
		loc.StartLine = nums[0]
	}

	return loc
}

func funcKey(pkgPath, receiver, name string) string {
	return fmt.Sprintf("%s|%s|%s", pkgPath, receiver, name)
}

func baseTypeName(typeStr string) string {
	if typeStr == "" {
		return ""
	}
	typeStr = strings.TrimPrefix(typeStr, "*")
	if idx := strings.LastIndex(typeStr, "."); idx != -1 {
		return typeStr[idx+1:]
	}
	return typeStr
}
