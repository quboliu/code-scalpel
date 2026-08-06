package ir

import (
	"fmt"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/common"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// JavaConverter converts Java (common) analysis results to standard IR
type JavaConverter struct {
	version string
}

// NewJavaConverter creates a new Java converter with version info
func NewJavaConverter(version string) *JavaConverter {
	return &JavaConverter{version: version}
}

// Language returns "java"
func (c *JavaConverter) Language() string {
	return "java"
}

// ToIR converts common.AnalysisResult to irv1.AnalysisResult
func (c *JavaConverter) ToIR(result interface{}) (*irv1.AnalysisResult, error) {
	javaResult, ok := result.(*common.AnalysisResult)
	if !ok {
		return nil, fmt.Errorf("expected *common.AnalysisResult, got %T", result)
	}

	ir := &irv1.AnalysisResult{
		Language:        javaResult.Language,
		AnalyzerVersion: c.version,
		AnalyzedAt:      timestamppb.New(time.Now()),
		Nodes:           make([]*irv1.Node, 0),
		Edges:           make([]*irv1.Edge, 0),
		Metrics:         &irv1.AnalysisMetrics{},
	}

	nodeByType := make(map[string]int64)
	edgeByType := make(map[string]int64)

	// Convert packages
	for _, pkg := range javaResult.Packages {
		pkgNodeID := fmt.Sprintf("pkg:%s", pkg.PkgPath)
		ir.Nodes = append(ir.Nodes, &irv1.Node{
			Id:            pkgNodeID,
			Type:          irv1.NodeType_NODE_TYPE_PACKAGE,
			Name:          pkg.Name,
			QualifiedName: pkg.PkgPath,
			Properties:    map[string]string{"file_count": fmt.Sprintf("%d", len(pkg.Files))},
		})
		nodeByType["PACKAGE"]++

		// Convert classes (stored as Structs in common format)
		for _, class := range pkg.Structs {
			classNodeID := fmt.Sprintf("class:%s.%s", pkg.PkgPath, class.Name)
			ir.Nodes = append(ir.Nodes, &irv1.Node{
				Id:            classNodeID,
				Type:          irv1.NodeType_NODE_TYPE_CLASS,
				Name:          class.Name,
				QualifiedName: fmt.Sprintf("%s.%s", pkg.PkgPath, class.Name),
				Location:      parseJavaLocation(class.Position),
				Properties:    map[string]string{"method_count": fmt.Sprintf("%d", len(class.Methods))},
			})
			nodeByType["CLASS"]++

			// Package contains class edge
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: classNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			})
			edgeByType["CONTAINS"]++

			// Convert methods
			for _, m := range class.Methods {
				methodNodeID := fmt.Sprintf("method:%s.%s.%s", pkg.PkgPath, class.Name, m.Name)
				ir.Nodes = append(ir.Nodes, &irv1.Node{
					Id:            methodNodeID,
					Type:          irv1.NodeType_NODE_TYPE_METHOD,
					Name:          m.Name,
					QualifiedName: fmt.Sprintf("%s.%s", class.Name, m.Name),
					Location:      parseJavaLocation(m.Position),
					Properties:    map[string]string{"signature": m.Signature},
				})
				nodeByType["METHOD"]++

				// Class defines method edge
				ir.Edges = append(ir.Edges, &irv1.Edge{
					SourceId: classNodeID,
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
				Location:      parseJavaLocation(iface.Position),
			})
			nodeByType["INTERFACE"]++

			// Package contains interface edge
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId: pkgNodeID,
				TargetId: ifaceNodeID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
			})
			edgeByType["CONTAINS"]++
		}
	}

	// Convert call graph edges.
	//
	// CallGraph 节点只携带 (ID, Function="<Class>.<Method>", Package)。方法节点 ID 形如
	// method:<pkgPath>.<Class>.<Method>，而 pkgPath == node.Package，故 cgnode 可无损重建为
	// 已声明的方法节点 ID。复刻 Go converter（pkg/analyzer/golang/ir_converter.go:365-423）的
	// cgNodeToTarget 范式：先把每个 cgnode 映射到真实节点（命中既有则复用，否则补建合成节点），
	// CALLS 边只对两端均解析成功者落边——彻底消除此前 cgnode:<id> 悬空边（被写图层 orphan-drop）。
	if javaResult.CallGraph != nil {
		declared := make(map[string]bool, len(ir.Nodes))
		for _, n := range ir.Nodes {
			declared[n.Id] = true
		}
		pkgNodeByPath := make(map[string]string, len(javaResult.Packages))
		for _, pkg := range javaResult.Packages {
			pkgNodeByPath[pkg.PkgPath] = fmt.Sprintf("pkg:%s", pkg.PkgPath)
		}

		cgNodeToTarget := make(map[int]string, len(javaResult.CallGraph.Nodes))
		for _, node := range javaResult.CallGraph.Nodes {
			if node.Function == "" {
				continue
			}
			targetID := fmt.Sprintf("method:%s.%s", node.Package, node.Function)
			if !declared[targetID] {
				// Fallback：cgnode 指向未声明的方法（如跨包/库方法）——补建合成 METHOD 节点，
				// 保证 CALLS 边不悬空（镜像 Go converter 的 fallback 分支）。
				ir.Nodes = append(ir.Nodes, &irv1.Node{
					Id:            targetID,
					Type:          irv1.NodeType_NODE_TYPE_METHOD,
					Name:          node.Function,
					QualifiedName: node.Function,
				})
				nodeByType["METHOD"]++
				declared[targetID] = true
				if pkgNodeID, ok := pkgNodeByPath[node.Package]; ok {
					ir.Edges = append(ir.Edges, &irv1.Edge{
						SourceId: pkgNodeID,
						TargetId: targetID,
						Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
					})
					edgeByType["CONTAINS"]++
				}
			}
			cgNodeToTarget[node.ID] = targetID
		}

		for _, edge := range javaResult.CallGraph.Edges {
			sourceID := cgNodeToTarget[edge.From]
			targetID := cgNodeToTarget[edge.To]
			if sourceID == "" || targetID == "" {
				continue
			}
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId:   sourceID,
				TargetId:   targetID,
				Type:       irv1.EdgeType_EDGE_TYPE_CALLS,
				Properties: map[string]string{"position": edge.Position},
			})
			edgeByType["CALLS"]++
		}
	}

	// Set metrics
	ir.Metrics = &irv1.AnalysisMetrics{
		TotalNodes:  int64(len(ir.Nodes)),
		TotalEdges:  int64(len(ir.Edges)),
		TotalFiles:  int64(javaResult.Statistics.NumPackages),
		NodesByType: nodeByType,
		EdgesByType: edgeByType,
	}

	return ir, nil
}

// parseJavaLocation parses a Java position string into Location
func parseJavaLocation(pos string) *irv1.Location {
	if pos == "" {
		return nil
	}
	return &irv1.Location{
		FilePath:  pos,
		StartLine: 0,
	}
}
