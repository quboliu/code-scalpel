package golang

import (
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestEnrichmentEndLineAndDoc(t *testing.T) {
	wd, _ := os.Getwd()
	projectRoot := filepath.Join(wd, "..", "..", "..")
	if _, err := os.Stat(filepath.Join(projectRoot, "go.mod")); err != nil {
		t.Skip("cannot find project root")
	}

	analyzer := NewSSAAnalyzer()
	result, err := analyzer.Analyze(context.Background(), projectRoot)
	if err != nil {
		t.Fatalf("Analyze failed: %v", err)
	}

	endLineCount := 0
	docCount := 0

	for _, node := range result.Nodes {
		if node.Location != nil && node.Location.EndLine > 0 {
			endLineCount++
		}
		if node.Properties != nil {
			if doc, ok := node.Properties["doc"]; ok && doc != "" {
				docCount++
			}
		}
	}

	t.Logf("Nodes with end_line: %d / %d", endLineCount, len(result.Nodes))
	t.Logf("Nodes with doc: %d / %d", docCount, len(result.Nodes))

	if endLineCount == 0 {
		t.Error("No nodes have end_line set")
	}
	if docCount == 0 {
		t.Error("No nodes have doc set")
	}

	// Verify FIELD_OF_TYPE edges
	fieldOfTypeCount := 0
	for _, edge := range result.Edges {
		if edge.Type.String() == "EDGE_TYPE_FIELD_OF_TYPE" {
			fieldOfTypeCount++
		}
	}
	if fieldOfTypeCount == 0 {
		t.Error("No FIELD_OF_TYPE edges generated")
	}
	t.Logf("FIELD_OF_TYPE edges: %d", fieldOfTypeCount)
}
