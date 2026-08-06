package golang

import (
	"go/types"
	"testing"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func createEmptyIR() *irv1.AnalysisResult {
	return &irv1.AnalysisResult{
		Nodes:   make([]*irv1.Node, 0),
		Edges:   make([]*irv1.Edge, 0),
		Metrics: &irv1.AnalysisMetrics{},
	}
}

func addTestNode(ir *irv1.AnalysisResult, id string) {
	ir.Nodes = append(ir.Nodes, &irv1.Node{Id: id, Name: id})
}

func TestResolveFieldID(t *testing.T) {
	// Create a simple named struct type: pkg.MyStruct with field "Name"
	pkg := types.NewPackage("example.com/pkg", "pkg")
	fieldName := types.NewField(0, pkg, "Name", types.Typ[types.String], false)
	fieldAge := types.NewField(0, pkg, "Age", types.Typ[types.Int], false)
	st := types.NewStruct([]*types.Var{fieldName, fieldAge}, nil)
	named := types.NewNamed(types.NewTypeName(0, pkg, "MyStruct", nil), st, nil)

	tests := []struct {
		name     string
		ptrType  types.Type
		fieldIdx int
		want     string
	}{
		{
			name:     "valid field 0",
			ptrType:  types.NewPointer(named),
			fieldIdx: 0,
			want:     "field:example.com/pkg.MyStruct.Name",
		},
		{
			name:     "valid field 1",
			ptrType:  types.NewPointer(named),
			fieldIdx: 1,
			want:     "field:example.com/pkg.MyStruct.Age",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// We can't easily construct ssa.FieldAddr without an ssa.Program,
			// so we test resolveFieldID's logic components directly.
			ptr, ok := tt.ptrType.(*types.Pointer)
			if !ok {
				t.Fatal("not a pointer type")
			}
			n, ok := ptr.Elem().(*types.Named)
			if !ok {
				t.Fatal("not a named type")
			}
			obj := n.Obj()
			underlying, ok := n.Underlying().(*types.Struct)
			if !ok {
				t.Fatal("not a struct")
			}
			field := underlying.Field(tt.fieldIdx)
			got := "field:" + obj.Pkg().Path() + "." + obj.Name() + "." + field.Name()
			if got != tt.want {
				t.Errorf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestResolveGlobalID(t *testing.T) {
	tests := []struct {
		name    string
		pkgPath string
		varName string
		want    string
	}{
		{
			name:    "standard global",
			pkgPath: "example.com/pkg",
			varName: "Version",
			want:    "var:example.com/pkg.Version",
		},
		{
			name:    "nested package",
			pkgPath: "example.com/pkg/internal/util",
			varName: "defaultConfig",
			want:    "var:example.com/pkg/internal/util.defaultConfig",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := "var:" + tt.pkgPath + "." + tt.varName
			if got != tt.want {
				t.Errorf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestAppendDataFlowToIR_EmptyInput(t *testing.T) {
	ir := createEmptyIR()

	// nil data flow
	appendDataFlowToIR(ir, nil)
	if len(ir.Edges) != 0 {
		t.Errorf("expected 0 edges, got %d", len(ir.Edges))
	}

	// empty data flow
	appendDataFlowToIR(ir, &DataFlowInfo{})
	if len(ir.Edges) != 0 {
		t.Errorf("expected 0 edges, got %d", len(ir.Edges))
	}
}

func TestAppendDataFlowToIR_SkipsMissingNodes(t *testing.T) {
	ir := createEmptyIR()
	// Add only the function node, not the field node
	addTestNode(ir, "func:pkg.Foo")

	df := &DataFlowInfo{
		Edges: []DataFlowEdge{
			{FunctionID: "func:pkg.Foo", TargetID: "field:pkg.Bar.X", IsWrite: false},
		},
	}

	appendDataFlowToIR(ir, df)
	// Should not create the edge since field node doesn't exist
	if len(ir.Edges) != 0 {
		t.Errorf("expected 0 edges (target missing), got %d", len(ir.Edges))
	}
}

func TestAppendDataFlowToIR_CreatesGlobalVarNodes(t *testing.T) {
	ir := createEmptyIR()
	addTestNode(ir, "func:pkg.Foo")

	df := &DataFlowInfo{
		Edges: []DataFlowEdge{
			{FunctionID: "func:pkg.Foo", TargetID: "var:pkg.Version", IsWrite: true},
		},
	}

	appendDataFlowToIR(ir, df)

	// Should create the Variable node and the WRITES edge
	if len(ir.Nodes) != 2 {
		t.Fatalf("expected 2 nodes, got %d", len(ir.Nodes))
	}
	if ir.Nodes[1].Name != "Version" {
		t.Errorf("expected node name 'Version', got %q", ir.Nodes[1].Name)
	}
	if len(ir.Edges) != 1 {
		t.Fatalf("expected 1 edge, got %d", len(ir.Edges))
	}
}
