package goscalpel

import (
	"reflect"
	"testing"

	tree_sitter "github.com/tree-sitter/go-tree-sitter"
)

func TestNewGoCodeAnalyzer(t *testing.T) {
	type args struct {
		filePath string
	}
	tests := []struct {
		name    string
		args    args
		want    *GoCodeAnalyzer
		wantErr bool
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := NewGoCodeAnalyzer(tt.args.filePath)
			if (err != nil) != tt.wantErr {
				t.Errorf("NewGoCodeAnalyzer() error = %v, wantErr %v", err, tt.wantErr)
				return
			}
			if !reflect.DeepEqual(got, tt.want) {
				t.Errorf("NewGoCodeAnalyzer() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestGoCodeAnalyzer_countNodeTypes(t *testing.T) {
	type fields struct {
		FilePath        string
		SourceCode      string
		Parser          *tree_sitter.Parser
		Tree            *tree_sitter.Tree
		RootNode        *tree_sitter.Node
		NodeTypeStats   map[string]int
		Structs         map[string]*StructInfo
		Methods         map[string][]FunctionInfo
		StandaloneFuncs []FunctionInfo
	}
	tests := []struct {
		name   string
		fields fields
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &GoCodeAnalyzer{
				FilePath:        tt.fields.FilePath,
				SourceCode:      tt.fields.SourceCode,
				Parser:          tt.fields.Parser,
				Tree:            tt.fields.Tree,
				RootNode:        tt.fields.RootNode,
				NodeTypeStats:   tt.fields.NodeTypeStats,
				Structs:         tt.fields.Structs,
				Methods:         tt.fields.Methods,
				StandaloneFuncs: tt.fields.StandaloneFuncs,
			}
			a.countNodeTypes()
		})
	}
}

func TestGoCodeAnalyzer_GetNodeTypeStatistics(t *testing.T) {
	type fields struct {
		FilePath        string
		SourceCode      string
		Parser          *tree_sitter.Parser
		Tree            *tree_sitter.Tree
		RootNode        *tree_sitter.Node
		NodeTypeStats   map[string]int
		Structs         map[string]*StructInfo
		Methods         map[string][]FunctionInfo
		StandaloneFuncs []FunctionInfo
	}
	tests := []struct {
		name   string
		fields fields
		want   NodeStatistics
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &GoCodeAnalyzer{
				FilePath:        tt.fields.FilePath,
				SourceCode:      tt.fields.SourceCode,
				Parser:          tt.fields.Parser,
				Tree:            tt.fields.Tree,
				RootNode:        tt.fields.RootNode,
				NodeTypeStats:   tt.fields.NodeTypeStats,
				Structs:         tt.fields.Structs,
				Methods:         tt.fields.Methods,
				StandaloneFuncs: tt.fields.StandaloneFuncs,
			}
			if got := a.GetNodeTypeStatistics(); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("GoCodeAnalyzer.GetNodeTypeStatistics() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestGoCodeAnalyzer_PrintNodeTypeStatistics(t *testing.T) {
	type fields struct {
		FilePath        string
		SourceCode      string
		Parser          *tree_sitter.Parser
		Tree            *tree_sitter.Tree
		RootNode        *tree_sitter.Node
		NodeTypeStats   map[string]int
		Structs         map[string]*StructInfo
		Methods         map[string][]FunctionInfo
		StandaloneFuncs []FunctionInfo
	}
	type args struct {
		saveJSON   bool
		outputPath []string
	}
	tests := []struct {
		name   string
		fields fields
		args   args
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &GoCodeAnalyzer{
				FilePath:        tt.fields.FilePath,
				SourceCode:      tt.fields.SourceCode,
				Parser:          tt.fields.Parser,
				Tree:            tt.fields.Tree,
				RootNode:        tt.fields.RootNode,
				NodeTypeStats:   tt.fields.NodeTypeStats,
				Structs:         tt.fields.Structs,
				Methods:         tt.fields.Methods,
				StandaloneFuncs: tt.fields.StandaloneFuncs,
			}
			a.PrintNodeTypeStatistics(tt.args.saveJSON, tt.args.outputPath...)
		})
	}
}

func TestGoCodeAnalyzer_GetNodeText(t *testing.T) {
	type fields struct {
		FilePath        string
		SourceCode      string
		Parser          *tree_sitter.Parser
		Tree            *tree_sitter.Tree
		RootNode        *tree_sitter.Node
		NodeTypeStats   map[string]int
		Structs         map[string]*StructInfo
		Methods         map[string][]FunctionInfo
		StandaloneFuncs []FunctionInfo
	}
	type args struct {
		node *tree_sitter.Node
	}
	tests := []struct {
		name   string
		fields fields
		args   args
		want   string
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &GoCodeAnalyzer{
				FilePath:        tt.fields.FilePath,
				SourceCode:      tt.fields.SourceCode,
				Parser:          tt.fields.Parser,
				Tree:            tt.fields.Tree,
				RootNode:        tt.fields.RootNode,
				NodeTypeStats:   tt.fields.NodeTypeStats,
				Structs:         tt.fields.Structs,
				Methods:         tt.fields.Methods,
				StandaloneFuncs: tt.fields.StandaloneFuncs,
			}
			if got := a.GetNodeText(tt.args.node); got != tt.want {
				t.Errorf("GoCodeAnalyzer.GetNodeText() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestGoCodeAnalyzer_FindNodesByType(t *testing.T) {
	type fields struct {
		FilePath        string
		SourceCode      string
		Parser          *tree_sitter.Parser
		Tree            *tree_sitter.Tree
		RootNode        *tree_sitter.Node
		NodeTypeStats   map[string]int
		Structs         map[string]*StructInfo
		Methods         map[string][]FunctionInfo
		StandaloneFuncs []FunctionInfo
	}
	type args struct {
		nodeType string
	}
	tests := []struct {
		name   string
		fields fields
		args   args
		want   []*tree_sitter.Node
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &GoCodeAnalyzer{
				FilePath:        tt.fields.FilePath,
				SourceCode:      tt.fields.SourceCode,
				Parser:          tt.fields.Parser,
				Tree:            tt.fields.Tree,
				RootNode:        tt.fields.RootNode,
				NodeTypeStats:   tt.fields.NodeTypeStats,
				Structs:         tt.fields.Structs,
				Methods:         tt.fields.Methods,
				StandaloneFuncs: tt.fields.StandaloneFuncs,
			}
			if got := a.FindNodesByType(tt.args.nodeType); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("GoCodeAnalyzer.FindNodesByType() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestGoCodeAnalyzer_GetNodesByType(t *testing.T) {
	type fields struct {
		FilePath        string
		SourceCode      string
		Parser          *tree_sitter.Parser
		Tree            *tree_sitter.Tree
		RootNode        *tree_sitter.Node
		NodeTypeStats   map[string]int
		Structs         map[string]*StructInfo
		Methods         map[string][]FunctionInfo
		StandaloneFuncs []FunctionInfo
	}
	type args struct {
		nodeType string
	}
	tests := []struct {
		name   string
		fields fields
		args   args
		want   []*tree_sitter.Node
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &GoCodeAnalyzer{
				FilePath:        tt.fields.FilePath,
				SourceCode:      tt.fields.SourceCode,
				Parser:          tt.fields.Parser,
				Tree:            tt.fields.Tree,
				RootNode:        tt.fields.RootNode,
				NodeTypeStats:   tt.fields.NodeTypeStats,
				Structs:         tt.fields.Structs,
				Methods:         tt.fields.Methods,
				StandaloneFuncs: tt.fields.StandaloneFuncs,
			}
			if got := a.GetNodesByType(tt.args.nodeType); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("GoCodeAnalyzer.GetNodesByType() = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestGoCodeAnalyzer_ParseStructFields(t *testing.T) {
	type fields struct {
		FilePath        string
		SourceCode      string
		Parser          *tree_sitter.Parser
		Tree            *tree_sitter.Tree
		RootNode        *tree_sitter.Node
		NodeTypeStats   map[string]int
		Structs         map[string]*StructInfo
		Methods         map[string][]FunctionInfo
		StandaloneFuncs []FunctionInfo
	}
	type args struct {
		structNode *tree_sitter.Node
	}
	tests := []struct {
		name   string
		fields fields
		args   args
		want   []StructField
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := &GoCodeAnalyzer{
				FilePath:        tt.fields.FilePath,
				SourceCode:      tt.fields.SourceCode,
				Parser:          tt.fields.Parser,
				Tree:            tt.fields.Tree,
				RootNode:        tt.fields.RootNode,
				NodeTypeStats:   tt.fields.NodeTypeStats,
				Structs:         tt.fields.Structs,
				Methods:         tt.fields.Methods,
				StandaloneFuncs: tt.fields.StandaloneFuncs,
			}
			if got := a.ParseStructFields(tt.args.structNode); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("GoCodeAnalyzer.ParseStructFields() = %v, want %v", got, tt.want)
			}
		})
	}
}

func Test_extractFieldDeclarations(t *testing.T) {
	type args struct {
		analyzer            *GoCodeAnalyzer
		typeDeclarationNode *tree_sitter.Node
	}
	tests := []struct {
		name string
		args args
		want []FieldInfo
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := extractFieldDeclarations(tt.args.analyzer, tt.args.typeDeclarationNode); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("extractFieldDeclarations() = %v, want %v", got, tt.want)
			}
		})
	}
}

func Test_findChildByKind(t *testing.T) {
	type args struct {
		node *tree_sitter.Node
		kind string
	}
	tests := []struct {
		name string
		args args
		want *tree_sitter.Node
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := findChildByKind(tt.args.node, tt.args.kind); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("findChildByKind() = %v, want %v", got, tt.want)
			}
		})
	}
}

func Test_findChildByKinds(t *testing.T) {
	type args struct {
		node  *tree_sitter.Node
		kinds []string
	}
	tests := []struct {
		name string
		args args
		want *tree_sitter.Node
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := findChildByKinds(tt.args.node, tt.args.kinds); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("findChildByKinds() = %v, want %v", got, tt.want)
			}
		})
	}
}

func Test_processFieldDeclaration(t *testing.T) {
	type args struct {
		analyzer  *GoCodeAnalyzer
		fieldDecl *tree_sitter.Node
	}
	tests := []struct {
		name string
		args args
		want []FieldInfo
	}{
		// TODO: Add test cases.
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := processFieldDeclaration(tt.args.analyzer, tt.args.fieldDecl); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("processFieldDeclaration() = %v, want %v", got, tt.want)
			}
		})
	}
}
