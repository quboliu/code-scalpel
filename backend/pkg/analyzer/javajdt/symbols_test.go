package javajdt

import (
	"encoding/json"
	"path/filepath"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestMapSymbolToNodeKinds(t *testing.T) {
	javaFile := "/workspace/com/example/Sample.java"
	tests := []struct {
		name       string
		kind       int
		parentID   string
		wantID     string
		wantType   irv1.NodeType
		wantProp   string
		wantPropOK bool
	}{
		{"file", 1, "", "file:/workspace/com/example/Sample.java", irv1.NodeType_NODE_TYPE_FILE, "", false},
		{"module", 2, "", "module:com.example", irv1.NodeType_NODE_TYPE_MODULE, "provenance", true},
		{"namespace", 3, "", "pkg:com.example", irv1.NodeType_NODE_TYPE_PACKAGE, "", false},
		{"package", 4, "", "pkg:com.example", irv1.NodeType_NODE_TYPE_PACKAGE, "", false},
		{"class", 5, "", "class:com.example.Sample", irv1.NodeType_NODE_TYPE_CLASS, "", false},
		{"method", 6, "class:com.example.Sample", "method:class:com.example.Sample.save", irv1.NodeType_NODE_TYPE_METHOD, "", false},
		{"property", 7, "class:com.example.Sample", "field:class:com.example.Sample.name", irv1.NodeType_NODE_TYPE_FIELD, "", false},
		{"field", 8, "class:com.example.Sample", "field:class:com.example.Sample.name", irv1.NodeType_NODE_TYPE_FIELD, "", false},
		{"constructor", 9, "class:com.example.Sample", "method:class:com.example.Sample.Sample", irv1.NodeType_NODE_TYPE_METHOD, "is_constructor", true},
		{"enum", 10, "", "enum:com.example.Status", irv1.NodeType_NODE_TYPE_ENUM, "", false},
		{"interface", 11, "", "iface:com.example.Repository", irv1.NodeType_NODE_TYPE_INTERFACE, "", false},
		{"function", 12, "class:com.example.Sample", "method:class:com.example.Sample.helper", irv1.NodeType_NODE_TYPE_METHOD, "", false},
		{"variable", 13, "method:class:com.example.Sample.save", "var:method:class:com.example.Sample.save.value", irv1.NodeType_NODE_TYPE_VARIABLE, "", false},
		{"constant", 14, "class:com.example.Sample", "const:class:com.example.Sample.LIMIT", irv1.NodeType_NODE_TYPE_CONSTANT, "", false},
		{"enum member", 22, "enum:com.example.Status", "const:enum:com.example.Status.ACTIVE", irv1.NodeType_NODE_TYPE_CONSTANT, "is_enum_member", true},
		{"type parameter", 26, "class:com.example.Sample", "typeparam:class:com.example.Sample.T", irv1.NodeType_NODE_TYPE_TYPE_PARAM, "entity_kind", true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			symbol := lspDocumentSymbol{
				Name: kindName(tt.kind),
				Kind: tt.kind,
				Range: lspRange{
					Start: lspPos{Line: 1, Character: 2},
					End:   lspPos{Line: 3, Character: 4},
				},
			}
			node := mapSymbolToNode(symbol, javaFile, "com.example", tt.parentID)
			if node == nil {
				t.Fatalf("mapSymbolToNode() = nil")
			}
			if node.Id != tt.wantID {
				t.Fatalf("Id = %q, want %q", node.Id, tt.wantID)
			}
			if node.Type != tt.wantType {
				t.Fatalf("Type = %s, want %s", node.Type, tt.wantType)
			}
			if got := node.Properties["line_start"]; got != "2" {
				t.Fatalf("line_start = %q, want 2", got)
			}
			if tt.wantPropOK {
				if got := node.Properties[tt.wantProp]; got == "" {
					t.Fatalf("Properties[%q] is empty", tt.wantProp)
				}
			}
		})
	}
}

func TestParseDocumentSymbolsNestedParameter(t *testing.T) {
	rootDir := t.TempDir()
	javaFile := filepath.Join(rootDir, "com", "example", "UserService.java")
	raw := mustMarshalSymbols(t, []lspDocumentSymbol{{
		Name: "UserService",
		Kind: lspKindClass,
		Children: []lspDocumentSymbol{{
			Name: "greet",
			Kind: lspKindMethod,
			Children: []lspDocumentSymbol{{
				Name: "name",
				Kind: lspKindVariable,
			}},
		}},
	}})

	result, err := parseDocumentSymbols(raw, javaFile, rootDir)
	if err != nil {
		t.Fatalf("parseDocumentSymbols() error = %v", err)
	}
	if result.PackageName != "com.example" {
		t.Fatalf("PackageName = %q, want com.example", result.PackageName)
	}
	if len(result.Nodes) != 3 {
		t.Fatalf("len(Nodes) = %d, want 3", len(result.Nodes))
	}
	want := []struct {
		id       string
		nodeType irv1.NodeType
	}{
		{"class:com.example.UserService", irv1.NodeType_NODE_TYPE_CLASS},
		{"method:class:com.example.UserService.greet", irv1.NodeType_NODE_TYPE_METHOD},
		{"param:method:class:com.example.UserService.greet.name", irv1.NodeType_NODE_TYPE_PARAMETER},
	}
	for i, tt := range want {
		if result.Nodes[i].Id != tt.id || result.Nodes[i].Type != tt.nodeType {
			t.Fatalf("Nodes[%d] = (%q, %s), want (%q, %s)", i, result.Nodes[i].Id, result.Nodes[i].Type, tt.id, tt.nodeType)
		}
	}
}

func TestParseDocumentSymbolsJdtSample(t *testing.T) {
	rootDir := t.TempDir()
	javaFile := filepath.Join(rootDir, "com", "example", "Sample.java")
	raw := json.RawMessage(`[
		{"name":"Repository","kind":11,"range":{"start":{"line":2,"character":0},"end":{"line":4,"character":1}},"selectionRange":{"start":{"line":2,"character":10},"end":{"line":2,"character":20}},"children":[
			{"name":"save","kind":6,"range":{"start":{"line":3,"character":4},"end":{"line":3,"character":26}},"selectionRange":{"start":{"line":3,"character":9},"end":{"line":3,"character":13}},"children":[
				{"name":"name","kind":13,"range":{"start":{"line":3,"character":21},"end":{"line":3,"character":25}},"selectionRange":{"start":{"line":3,"character":21},"end":{"line":3,"character":25}}}
			]}
		]},
		{"name":"Logger","kind":11,"range":{"start":{"line":6,"character":0},"end":{"line":8,"character":1}},"selectionRange":{"start":{"line":6,"character":10},"end":{"line":6,"character":16}},"children":[]},
		{"name":"UserService","kind":5,"range":{"start":{"line":10,"character":0},"end":{"line":23,"character":1}},"selectionRange":{"start":{"line":10,"character":13},"end":{"line":10,"character":24}},"children":[
			{"name":"prefix","kind":8,"range":{"start":{"line":11,"character":4},"end":{"line":11,"character":32}},"selectionRange":{"start":{"line":11,"character":25},"end":{"line":11,"character":31}}},
			{"name":"UserService","kind":9,"range":{"start":{"line":13,"character":4},"end":{"line":15,"character":5}},"selectionRange":{"start":{"line":13,"character":11},"end":{"line":13,"character":22}},"children":[
				{"name":"prefix","kind":13,"range":{"start":{"line":13,"character":30},"end":{"line":13,"character":36}},"selectionRange":{"start":{"line":13,"character":30},"end":{"line":13,"character":36}}}
			]},
			{"name":"save","kind":6,"range":{"start":{"line":18,"character":4},"end":{"line":20,"character":5}},"selectionRange":{"start":{"line":18,"character":16},"end":{"line":18,"character":20}},"children":[
				{"name":"name","kind":13,"range":{"start":{"line":18,"character":28},"end":{"line":18,"character":32}},"selectionRange":{"start":{"line":18,"character":28},"end":{"line":18,"character":32}}}
			]},
			{"name":"greet","kind":6,"range":{"start":{"line":22,"character":4},"end":{"line":24,"character":5}},"selectionRange":{"start":{"line":22,"character":18},"end":{"line":22,"character":23}},"children":[
				{"name":"name","kind":13,"range":{"start":{"line":22,"character":31},"end":{"line":22,"character":35}},"selectionRange":{"start":{"line":22,"character":31},"end":{"line":22,"character":35}}}
			]}
		]}
	]`)

	result, err := parseDocumentSymbols(raw, javaFile, rootDir)
	if err != nil {
		t.Fatalf("parseDocumentSymbols() error = %v", err)
	}
	if result.PackageName != "com.example" {
		t.Fatalf("PackageName = %q, want com.example", result.PackageName)
	}
	counts := countNodesByType(result.Nodes)
	wantCounts := map[string]int64{
		"INTERFACE": 2,
		"CLASS":     1,
		"FIELD":     1,
		"METHOD":    4,
		"PARAMETER": 4,
	}
	for nodeType, want := range wantCounts {
		if got := counts[nodeType]; got != want {
			t.Fatalf("counts[%s] = %d, want %d", nodeType, got, want)
		}
	}
}

func TestParseDocumentSymbolsTypeParameterOf(t *testing.T) {
	rootDir := t.TempDir()
	javaFile := filepath.Join(rootDir, "com", "example", "UserService.java")
	raw := mustMarshalSymbols(t, []lspDocumentSymbol{{
		Name: "UserService",
		Kind: lspKindClass,
		Children: []lspDocumentSymbol{{
			Name: "T",
			Kind: lspKindTypeParameter,
		}},
	}})

	result, err := parseDocumentSymbols(raw, javaFile, rootDir)
	if err != nil {
		t.Fatalf("parseDocumentSymbols() error = %v", err)
	}
	if len(result.Nodes) != 2 {
		t.Fatalf("len(Nodes) = %d, want 2", len(result.Nodes))
	}
	typeParam := result.Nodes[1]
	if typeParam.Id != "typeparam:class:com.example.UserService.T" {
		t.Fatalf("TYPE_PARAM id = %q", typeParam.Id)
	}
	if typeParam.Type != irv1.NodeType_NODE_TYPE_TYPE_PARAM {
		t.Fatalf("TYPE_PARAM type = %s", typeParam.Type)
	}
	assertEdge(t, result.Edges, "typeparam:class:com.example.UserService.T", "class:com.example.UserService", irv1.EdgeType_EDGE_TYPE_TYPE_PARAM_OF)
}

func TestMapSymbolToNodeSkipsUnknownKind(t *testing.T) {
	node := mapSymbolToNode(lspDocumentSymbol{Name: "mystery", Kind: 99}, "/workspace/Sample.java", "com.example", "")
	if node != nil {
		t.Fatalf("mapSymbolToNode() = %#v, want nil", node)
	}
}

func mustMarshalSymbols(t *testing.T, symbols []lspDocumentSymbol) json.RawMessage {
	t.Helper()
	raw, err := json.Marshal(symbols)
	if err != nil {
		t.Fatalf("marshal symbols: %v", err)
	}
	return raw
}

func kindName(kind int) string {
	switch kind {
	case lspKindFile:
		return "Sample.java"
	case lspKindModule, lspKindNamespace, lspKindPackage:
		return "com.example"
	case lspKindClass:
		return "Sample"
	case lspKindMethod:
		return "save"
	case lspKindProperty, lspKindField:
		return "name"
	case lspKindConstructor:
		return "Sample"
	case lspKindEnum:
		return "Status"
	case lspKindInterface:
		return "Repository"
	case lspKindFunction:
		return "helper"
	case lspKindVariable:
		return "value"
	case lspKindConstant:
		return "LIMIT"
	case lspKindEnumMember:
		return "ACTIVE"
	case lspKindTypeParameter:
		return "T"
	default:
		return "unknown"
	}
}
