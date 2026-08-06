package rustanalyzer

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestAnalyzeRustDocumentSymbolsWithMockLSPMapsNodeTypes(t *testing.T) {
	mockCmd, _ := writeMockLSPCommand(t)
	analyzer := New(RaConfig{RaCmd: mockCmd})

	rootDir := t.TempDir()
	srcDir := filepath.Join(rootDir, "src")
	if err := os.MkdirAll(srcDir, 0o755); err != nil {
		t.Fatalf("mkdir src: %v", err)
	}
	if err := os.WriteFile(filepath.Join(rootDir, "Cargo.toml"), []byte("[package]\nname = \"rust-spike\"\nversion = \"0.1.0\"\nedition = \"2021\"\n"), 0o600); err != nil {
		t.Fatalf("write Cargo.toml: %v", err)
	}
	if err := os.WriteFile(filepath.Join(srcDir, "lib.rs"), []byte("pub mod models;\n"), 0o600); err != nil {
		t.Fatalf("write lib.rs: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	result, err := analyzer.Analyze(ctx, rootDir)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if got := len(result.Metrics.NodesByType); got < 10 {
		t.Fatalf("NodeType varieties = %d, want >= 10: %#v", got, result.Metrics.NodesByType)
	}

	structID := "struct:rust_spike::models::User"
	traitID := "trait:rust_spike::Greeter"
	fnID := "fn:rust_spike::make_user"

	for _, tt := range []struct {
		id       string
		nodeType irv1.NodeType
		parentID string
	}{
		{"field:" + structID + ".name", irv1.NodeType_NODE_TYPE_FIELD, structID},
		{"method:" + structID + ".display", irv1.NodeType_NODE_TYPE_METHOD, structID},
		{"method:" + traitID + ".greet", irv1.NodeType_NODE_TYPE_METHOD, traitID},
		{"typeparam:" + structID + "::T", irv1.NodeType_NODE_TYPE_TYPE_PARAM, structID},
		{"typeparam:" + fnID + "::T", irv1.NodeType_NODE_TYPE_TYPE_PARAM, fnID},
	} {
		node := findNode(result.Nodes, tt.id)
		if node == nil {
			t.Fatalf("missing node %s", tt.id)
		}
		if node.Type != tt.nodeType {
			t.Fatalf("%s Type = %s, want %s", tt.id, node.Type, tt.nodeType)
		}
		if got := node.Properties["parent_id"]; got != tt.parentID {
			t.Fatalf("%s parent_id = %q, want %q", tt.id, got, tt.parentID)
		}
	}
}

func TestParseDocumentSymbolsSkipsUnknownKind(t *testing.T) {
	node := mapSymbolToNode(lspDocumentSymbol{Name: "mystery", Kind: 99}, "/workspace/src/lib.rs", "crate", "")
	if node != nil {
		t.Fatalf("mapSymbolToNode() = %#v, want nil", node)
	}
}

func findNode(nodes []*irv1.Node, id string) *irv1.Node {
	for _, node := range nodes {
		if node != nil && node.Id == id {
			return node
		}
	}
	return nil
}
