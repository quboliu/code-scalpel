package treesitter

import (
	"context"
	"fmt"
	"path/filepath"

	sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_c "github.com/tree-sitter/tree-sitter-c/bindings/go"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// CAnalyzer analyzes C source code using tree-sitter.
type CAnalyzer struct {
	BaseAnalyzer
}

// NewCAnalyzer creates a new C analyzer.
func NewCAnalyzer() *CAnalyzer {
	lang := tree_sitter_c.Language()
	return &CAnalyzer{
		BaseAnalyzer: BaseAnalyzer{
			language:   analyzer.LanguageC,
			extensions: []string{".c", ".h"},
			parser:     NewParser(sitter.NewLanguage(lang)),
		},
	}
}

// Analyze performs C code analysis.
func (a *CAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	files, err := WalkFiles(rootDir, a.extensions)
	if err != nil {
		return nil, fmt.Errorf("failed to walk files: %w", err)
	}

	result := &irv1.AnalysisResult{
		Language: a.language,
		Nodes:    make([]*irv1.Node, 0),
		Edges:    make([]*irv1.Edge, 0),
	}

	for _, file := range files {
		tree, content, err := a.parser.ParseFile(ctx, file)
		if err != nil {
			continue
		}

		relPath, _ := filepath.Rel(rootDir, file)
		a.extractNodes(tree.RootNode(), content, relPath, result)
		tree.Close()
	}

	return result, nil
}

func (a *CAnalyzer) extractNodes(root *sitter.Node, content []byte, file string, result *irv1.AnalysisResult) {
	for i := uint(0); i < root.ChildCount(); i++ {
		child := root.Child(i)
		if child == nil {
			continue
		}

		switch child.Kind() {
		case "function_definition":
			a.extractFunction(child, content, file, result)
		case "struct_specifier":
			a.extractStruct(child, content, file, result)
		case "enum_specifier":
			a.extractEnum(child, content, file, result)
		case "type_definition":
			a.extractTypedef(child, content, file, result)
		}
	}
}

func (a *CAnalyzer) extractFunction(node *sitter.Node, content []byte, file string, result *irv1.AnalysisResult) {
	declarator := FindChildByType(node, "function_declarator")
	if declarator == nil {
		return
	}

	nameNode := FindChildByType(declarator, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	id := generateID("func", name)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	funcNode := CreateNode(irv1.NodeType_NODE_TYPE_FUNCTION, id, name, name, file, startLine, endLine)
	result.Nodes = append(result.Nodes, funcNode)
}

func (a *CAnalyzer) extractStruct(node *sitter.Node, content []byte, file string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "type_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	id := generateID("struct", name)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	structNode := CreateNode(irv1.NodeType_NODE_TYPE_STRUCT, id, name, name, file, startLine, endLine)
	result.Nodes = append(result.Nodes, structNode)
}

func (a *CAnalyzer) extractEnum(node *sitter.Node, content []byte, file string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "type_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	id := generateID("enum", name)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	enumNode := CreateNode(irv1.NodeType_NODE_TYPE_ENUM, id, name, name, file, startLine, endLine)
	result.Nodes = append(result.Nodes, enumNode)
}

func (a *CAnalyzer) extractTypedef(node *sitter.Node, content []byte, file string, result *irv1.AnalysisResult) {
	declarator := FindChildByType(node, "type_identifier")
	if declarator == nil {
		return
	}

	name := GetNodeText(declarator, content)
	id := generateID("typedef", name)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	typedefNode := CreateNode(irv1.NodeType_NODE_TYPE_TYPE_ALIAS, id, name, name, file, startLine, endLine)
	result.Nodes = append(result.Nodes, typedefNode)
}

func init() {
	analyzer.Register(NewCAnalyzer())
}
