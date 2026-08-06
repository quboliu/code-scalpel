package javajdt

import (
	"path/filepath"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestParseDocumentSymbolsModuleNode(t *testing.T) {
	rootDir := t.TempDir()
	javaFile := filepath.Join(rootDir, "module-info.java")
	raw := mustMarshalSymbols(t, []lspDocumentSymbol{{
		Name: "com.example.spike",
		Kind: lspKindModule,
		Range: lspRange{
			Start: lspPos{Line: 0, Character: 0},
			End:   lspPos{Line: 2, Character: 1},
		},
	}})

	result, err := parseDocumentSymbols(raw, javaFile, rootDir)
	if err != nil {
		t.Fatalf("parseDocumentSymbols() error = %v", err)
	}
	if len(result.Nodes) != 1 {
		t.Fatalf("len(Nodes) = %d, want 1", len(result.Nodes))
	}
	node := result.Nodes[0]
	if node.Id != "module:com.example.spike" {
		t.Fatalf("module Id = %q", node.Id)
	}
	if node.Type != irv1.NodeType_NODE_TYPE_MODULE {
		t.Fatalf("module Type = %s", node.Type)
	}
	if node.Properties["provenance"] != "static" {
		t.Fatalf("module provenance = %q, want static", node.Properties["provenance"])
	}
}

func TestModuleNodeFromSourceFallback(t *testing.T) {
	rootDir := t.TempDir()
	javaFile := filepath.Join(rootDir, "module-info.java")
	node := moduleNodeFromSource([]byte("open module com.example.spike {\n    exports com.example;\n}\n"), javaFile, rootDir)
	if node == nil {
		t.Fatalf("moduleNodeFromSource() = nil")
	}
	if node.Id != "module:com.example.spike" {
		t.Fatalf("Id = %q", node.Id)
	}
	if node.Type != irv1.NodeType_NODE_TYPE_MODULE {
		t.Fatalf("Type = %s", node.Type)
	}
	if node.Location.FilePath != "module-info.java" {
		t.Fatalf("Location.FilePath = %q", node.Location.FilePath)
	}
}
