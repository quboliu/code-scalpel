package ir

import (
	"fmt"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// GoConverter converts Go analysis results to standard IR
type GoConverter struct {
	version string
}

// NewGoConverter creates a new Go converter with version info
func NewGoConverter(version string) *GoConverter {
	return &GoConverter{version: version}
}

// Language returns "go"
func (c *GoConverter) Language() string {
	return "go"
}

// ToIR converts golang.AnalysisResult to irv1.AnalysisResult
func (c *GoConverter) ToIR(result interface{}) (*irv1.AnalysisResult, error) {
	goResult, ok := result.(*golang.AnalysisResult)
	if !ok {
		return nil, fmt.Errorf("expected *golang.AnalysisResult, got %T", result)
	}

	ir := &irv1.AnalysisResult{
		Language:        "go",
		AnalyzerVersion: c.version,
		AnalyzedAt:      timestamppb.New(time.Now()),
		Nodes:           make([]*irv1.Node, 0),
		Edges:           make([]*irv1.Edge, 0),
		Metrics:         &irv1.AnalysisMetrics{},
	}

	nodeByType := make(map[string]int64)
	edgeByType := make(map[string]int64)
	nodeIDMap := make(map[string]bool) // track generated node IDs

	// Convert packages
	for _, pkg := range goResult.Packages {
		pkgNodeID := fmt.Sprintf("pkg:%s", pkg.PkgPath)
		ir.Nodes = append(ir.Nodes, &irv1.Node{
			Id:            pkgNodeID,
			Type:          irv1.NodeType_NODE_TYPE_PACKAGE,
			Name:          pkg.Name,
			QualifiedName: pkg.PkgPath,
			Properties:    map[string]string{"file_count": fmt.Sprintf("%d", len(pkg.Files))},
		})
		nodeByType["PACKAGE"]++
		nodeIDMap[pkgNodeID] = true

		// Convert structs
		for _, s := range pkg.Structs {
			structNodeID := fmt.Sprintf("struct:%s.%s", pkg.PkgPath, s.Name)
			ir.Nodes = append(ir.Nodes, &irv1.Node{
				Id:            structNodeID,
				Type:          irv1.NodeType_NODE_TYPE_STRUCT,
				Name:          s.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, s.Name),
				Location:      parseLocation(s.Position),
				Properties:    map[string]string{"method_count": fmt.Sprintf("%d", len(s.Methods))},
			})
			nodeByType["STRUCT"]++
			nodeIDMap[structNodeID] = true

			// Package contains struct edge
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: structNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			})
			edgeByType["CONTAINS"]++

			// Convert methods
			for _, m := range s.Methods {
				methodNodeID := fmt.Sprintf("method:%s.%s.%s", pkg.PkgPath, s.Name, m.Name)
				ir.Nodes = append(ir.Nodes, &irv1.Node{
					Id:            methodNodeID,
					Type:          irv1.NodeType_NODE_TYPE_METHOD,
					Name:          m.Name,
					QualifiedName: fmt.Sprintf("(%s).%s", s.Name, m.Name),
					Location:      parseLocation(m.Position),
					Properties:    map[string]string{"signature": m.Signature},
				})
				nodeByType["METHOD"]++
				nodeIDMap[methodNodeID] = true

				// Struct defines method edge
				ir.Edges = append(ir.Edges, &irv1.Edge{
					SourceId: structNodeID,
					TargetId: methodNodeID,
					Type:     irv1.EdgeType_EDGE_TYPE_DEFINES,
				})
				edgeByType["DEFINES"]++
			}
		}

		// Convert interfaces
		for _, iface := range pkg.Interfaces {
			ifaceNodeID := fmt.Sprintf("interface:%s.%s", pkg.PkgPath, iface.Name)
			ir.Nodes = append(ir.Nodes, &irv1.Node{
				Id:            ifaceNodeID,
				Type:          irv1.NodeType_NODE_TYPE_INTERFACE,
				Name:          iface.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, iface.Name),
				Location:      parseLocation(iface.Position),
			})
			nodeByType["INTERFACE"]++
			nodeIDMap[ifaceNodeID] = true

			// Package contains interface edge
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: ifaceNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			})
			edgeByType["CONTAINS"]++
		}

		// Convert functions
		for _, f := range pkg.Functions {
			funcNodeID := fmt.Sprintf("func:%s.%s", pkg.PkgPath, f.Name)
			ir.Nodes = append(ir.Nodes, &irv1.Node{
				Id:            funcNodeID,
				Type:          irv1.NodeType_NODE_TYPE_FUNCTION,
				Name:          f.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, f.Name),
				Location:      parseLocation(f.Position),
				Properties:    map[string]string{"signature": f.Signature},
			})
			nodeByType["FUNCTION"]++
			nodeIDMap[funcNodeID] = true

			// Package contains function edge
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: funcNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			})
			edgeByType["CONTAINS"]++
		}
	}

	// Convert call graph edges
	if goResult.CallGraph != nil {
		// Build function ID map from call graph nodes
		cgNodeMap := make(map[int]string)
		for _, node := range goResult.CallGraph.Nodes {
			cgNodeMap[node.ID] = node.Function
		}

		for _, edge := range goResult.CallGraph.Edges {
			callerFunc := cgNodeMap[edge.From]
			calleeFunc := cgNodeMap[edge.To]
			if callerFunc != "" && calleeFunc != "" {
				ir.Edges = append(ir.Edges, &irv1.Edge{
					SourceId:   fmt.Sprintf("cgnode:%d", edge.From),
					TargetId:   fmt.Sprintf("cgnode:%d", edge.To),
					Type:       irv1.EdgeType_EDGE_TYPE_CALLS,
					Properties: map[string]string{"caller": callerFunc, "callee": calleeFunc, "position": edge.Position},
				})
				edgeByType["CALLS"]++
			}
		}
	}

	// Set metrics
	ir.Metrics = &irv1.AnalysisMetrics{
		TotalNodes:  int64(len(ir.Nodes)),
		TotalEdges:  int64(len(ir.Edges)),
		TotalFiles:  int64(goResult.Statistics.NumPackages),
		NodesByType: nodeByType,
		EdgesByType: edgeByType,
	}

	return ir, nil
}

// parseLocation parses a Go position string (e.g., "file.go:10:5") into Location
func parseLocation(pos string) *irv1.Location {
	if pos == "" {
		return nil
	}
	// Simple implementation - in production would parse properly
	return &irv1.Location{
		FilePath:  pos,
		StartLine: 0,
	}
}
