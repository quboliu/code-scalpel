package treesitter

import (
	"context"
	"fmt"
	"path/filepath"

	sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_rust "github.com/tree-sitter/tree-sitter-rust/bindings/go"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// RustAnalyzer analyzes Rust source code using tree-sitter.
type RustAnalyzer struct {
	BaseAnalyzer
}

// NewRustAnalyzer creates a new Rust analyzer.
func NewRustAnalyzer() *RustAnalyzer {
	lang := tree_sitter_rust.Language()
	return &RustAnalyzer{
		BaseAnalyzer: BaseAnalyzer{
			language:   analyzer.LanguageRust,
			extensions: []string{".rs"},
			parser:     NewParser(sitter.NewLanguage(lang)),
		},
	}
}

// Analyze performs Rust code analysis.
func (a *RustAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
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
		a.extractNodes(tree.RootNode(), content, relPath, "", result)
		tree.Close()
	}

	return result, nil
}

func (a *RustAnalyzer) extractNodes(node *sitter.Node, content []byte, file, modPath string, result *irv1.AnalysisResult) {
	for i := uint(0); i < node.ChildCount(); i++ {
		child := node.Child(i)
		if child == nil {
			continue
		}

		switch child.Kind() {
		case "mod_item":
			a.extractModule(child, content, file, modPath, result)
		case "function_item":
			a.extractFunction(child, content, file, modPath, result)
		case "struct_item":
			a.extractStruct(child, content, file, modPath, result)
		case "enum_item":
			a.extractEnum(child, content, file, modPath, result)
		case "trait_item":
			a.extractTrait(child, content, file, modPath, result)
		case "impl_item":
			a.extractImpl(child, content, file, modPath, result)
		}
	}
}

func (a *RustAnalyzer) extractModule(node *sitter.Node, content []byte, file, modPath string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if modPath != "" {
		qualifiedName = fmt.Sprintf("%s::%s", modPath, name)
	}

	id := generateID("mod", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	modNode := CreateNode(irv1.NodeType_NODE_TYPE_PACKAGE, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, modNode)

	// Extract nested declarations
	body := FindChildByType(node, "declaration_list")
	if body != nil {
		a.extractNodes(body, content, file, qualifiedName, result)
	}
}

func (a *RustAnalyzer) extractFunction(node *sitter.Node, content []byte, file, modPath string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if modPath != "" {
		qualifiedName = fmt.Sprintf("%s::%s", modPath, name)
	}

	id := generateID("func", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	funcNode := CreateNode(irv1.NodeType_NODE_TYPE_FUNCTION, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, funcNode)
}

func (a *RustAnalyzer) extractStruct(node *sitter.Node, content []byte, file, modPath string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "type_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if modPath != "" {
		qualifiedName = fmt.Sprintf("%s::%s", modPath, name)
	}

	id := generateID("struct", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	structNode := CreateNode(irv1.NodeType_NODE_TYPE_STRUCT, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, structNode)
}

func (a *RustAnalyzer) extractEnum(node *sitter.Node, content []byte, file, modPath string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "type_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if modPath != "" {
		qualifiedName = fmt.Sprintf("%s::%s", modPath, name)
	}

	id := generateID("enum", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	enumNode := CreateNode(irv1.NodeType_NODE_TYPE_ENUM, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, enumNode)
}

func (a *RustAnalyzer) extractTrait(node *sitter.Node, content []byte, file, modPath string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "type_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if modPath != "" {
		qualifiedName = fmt.Sprintf("%s::%s", modPath, name)
	}

	id := generateID("trait", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	traitNode := CreateNode(irv1.NodeType_NODE_TYPE_INTERFACE, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, traitNode)
}

func (a *RustAnalyzer) extractImpl(node *sitter.Node, content []byte, file, modPath string, result *irv1.AnalysisResult) {
	// Get the type being implemented
	typeNode := FindChildByType(node, "type_identifier")
	if typeNode == nil {
		return
	}

	typeName := GetNodeText(typeNode, content)

	// Extract methods
	body := FindChildByType(node, "declaration_list")
	if body == nil {
		return
	}

	for i := uint(0); i < body.ChildCount(); i++ {
		child := body.Child(i)
		if child == nil || child.Kind() != "function_item" {
			continue
		}

		nameNode := FindChildByType(child, "identifier")
		if nameNode == nil {
			continue
		}

		name := GetNodeText(nameNode, content)
		qualifiedName := fmt.Sprintf("%s::%s", typeName, name)
		if modPath != "" {
			qualifiedName = fmt.Sprintf("%s::%s::%s", modPath, typeName, name)
		}

		id := generateID("method", qualifiedName)
		startLine := int32(child.StartPosition().Row + 1)
		endLine := int32(child.EndPosition().Row + 1)

		methodNode := CreateNode(irv1.NodeType_NODE_TYPE_METHOD, id, name, qualifiedName, file, startLine, endLine)
		result.Nodes = append(result.Nodes, methodNode)
	}
}

func init() {
	analyzer.Register(NewRustAnalyzer())
}
