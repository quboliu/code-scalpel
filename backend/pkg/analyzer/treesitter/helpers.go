package treesitter

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	sitter "github.com/tree-sitter/go-tree-sitter"
	"google.golang.org/protobuf/types/known/timestamppb"
)

const (
	// AnalyzerVersion identifies the observable TreeSitter fallback adapter.
	AnalyzerVersion = "treesitter-fallback-v1"

	fallbackProvenance = "tree-sitter-fallback"
	defaultConfidence  = "1.0"
	defaultResolution  = "syntactic"
)

// NewAnalysisResult initializes a TreeSitter analysis result with observable metadata.
func NewAnalysisResult(language string) *irv1.AnalysisResult {
	return &irv1.AnalysisResult{
		Language:        language,
		AnalyzerVersion: AnalyzerVersion,
		AnalyzedAt:      timestamppb.Now(),
		Nodes:           make([]*irv1.Node, 0),
		Edges:           make([]*irv1.Edge, 0),
		Metrics:         &irv1.AnalysisMetrics{},
	}
}

// NewFileNode creates the required FILE node for a parsed source file.
func NewFileNode(language, relPath string, root *sitter.Node) *irv1.Node {
	endLine := int32(1)
	endColumn := int32(1)
	if root != nil {
		endLine = int32(root.EndPosition().Row + 1)
		endColumn = int32(root.EndPosition().Column + 1)
	}
	node := CreateNode(irv1.NodeType_NODE_TYPE_FILE, generateID("file", relPath), filepath.Base(relPath), relPath, relPath, 1, endLine)
	node.Location.StartColumn = 1
	node.Location.EndColumn = endColumn
	node.Properties["language"] = language
	node.Properties["analyzer"] = AnalyzerVersion
	node.Properties["provenance"] = fallbackProvenance
	return node
}

// AddDeclaresEdge records FILE -> DECLARES for a top-level source entity.
func AddDeclaresEdge(result *irv1.AnalysisResult, fileID string, entity *irv1.Node) {
	if result == nil || entity == nil || fileID == "" {
		return
	}
	result.Edges = append(result.Edges, CreateEdge(irv1.EdgeType_EDGE_TYPE_DECLARES, fileID, entity.Id))
}

// FinalizeResult normalizes metadata and recomputes metrics from the actual graph.
func FinalizeResult(result *irv1.AnalysisResult, totalFiles int64, startedAt time.Time) *irv1.AnalysisResult {
	if result == nil {
		return nil
	}
	if result.AnalyzerVersion == "" {
		result.AnalyzerVersion = AnalyzerVersion
	}
	if result.AnalyzedAt == nil {
		result.AnalyzedAt = timestamppb.Now()
	}
	for _, node := range result.GetNodes() {
		if node == nil {
			continue
		}
		if node.Properties == nil {
			node.Properties = make(map[string]string)
		}
		setDefaultProperty(node.Properties, "language", result.GetLanguage())
		setDefaultProperty(node.Properties, "analyzer", result.GetAnalyzerVersion())
		setDefaultProperty(node.Properties, "provenance", fallbackProvenance)
	}
	for _, edge := range result.GetEdges() {
		if edge == nil {
			continue
		}
		if edge.Properties == nil {
			edge.Properties = make(map[string]string)
		}
		ensureEdgeProperties(edge.Properties)
		setDefaultProperty(edge.Properties, "language", result.GetLanguage())
		setDefaultProperty(edge.Properties, "analyzer", result.GetAnalyzerVersion())
	}
	duration := time.Since(startedAt).Milliseconds()
	if duration < 0 {
		duration = 0
	}
	result.Metrics = &irv1.AnalysisMetrics{
		TotalFiles:  totalFiles,
		TotalNodes:  int64(len(result.GetNodes())),
		TotalEdges:  int64(len(result.GetEdges())),
		DurationMs:  duration,
		NodesByType: countNodesByType(result.GetNodes()),
		EdgesByType: countEdgesByType(result.GetEdges()),
	}
	return result
}

func generateID(prefix, name string) string {
	hash := sha256.Sum256([]byte(name))
	return fmt.Sprintf("%s_%s", prefix, hex.EncodeToString(hash[:8]))
}

func generateScopedID(prefix, file, name string, node *sitter.Node) string {
	identity := strings.Join([]string{file, name, nodeRangeKey(node)}, "\x00")
	return generateID(prefix, identity)
}

func nodeRangeKey(node *sitter.Node) string {
	if node == nil {
		return ""
	}
	start := node.StartPosition()
	end := node.EndPosition()
	return fmt.Sprintf("%d:%d-%d:%d", start.Row, start.Column, end.Row, end.Column)
}

func defaultEdgeProperties() map[string]string {
	props := make(map[string]string, 5)
	ensureEdgeProperties(props)
	return props
}

func ensureEdgeProperties(props map[string]string) {
	if props == nil {
		return
	}
	setDefaultProperty(props, "provenance", fallbackProvenance)
	setDefaultProperty(props, "confidence", defaultConfidence)
	setDefaultProperty(props, "resolution", defaultResolution)
}

func setDefaultProperty(props map[string]string, key, value string) {
	if props == nil || strings.TrimSpace(value) == "" {
		return
	}
	if strings.TrimSpace(props[key]) == "" {
		props[key] = value
	}
}

func countNodesByType(nodes []*irv1.Node) map[string]int64 {
	counts := make(map[string]int64)
	for _, node := range nodes {
		if node == nil {
			continue
		}
		counts[strings.TrimPrefix(node.GetType().String(), "NODE_TYPE_")]++
	}
	return counts
}

func countEdgesByType(edges []*irv1.Edge) map[string]int64 {
	counts := make(map[string]int64)
	for _, edge := range edges {
		if edge == nil {
			continue
		}
		counts[strings.TrimPrefix(edge.GetType().String(), "EDGE_TYPE_")]++
	}
	return counts
}
