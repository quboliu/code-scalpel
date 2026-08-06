package treesitter

import (
	"context"
	"fmt"
	"path/filepath"
	"time"

	sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_cpp "github.com/tree-sitter/tree-sitter-cpp/bindings/go"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// CppAnalyzer analyzes C++ source code using tree-sitter.
type CppAnalyzer struct {
	BaseAnalyzer
}

// NewCppAnalyzer creates a new C++ analyzer.
func NewCppAnalyzer() *CppAnalyzer {
	lang := tree_sitter_cpp.Language()
	return &CppAnalyzer{
		BaseAnalyzer: BaseAnalyzer{
			language:   analyzer.LanguageCpp,
			extensions: []string{".cpp", ".cc", ".cxx", ".hpp", ".h"},
			parser:     NewParser(sitter.NewLanguage(lang)),
		},
	}
}

// Analyze performs C++ code analysis.
func (a *CppAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()
	files, err := WalkFiles(rootDir, a.extensions)
	if err != nil {
		return nil, fmt.Errorf("failed to walk files: %w", err)
	}
	parser := a.parser.Clone()
	defer parser.Close()

	result := NewAnalysisResult(a.language)
	analyzedFiles := int64(0)

	for _, file := range files {
		tree, content, err := parser.ParseFile(ctx, file)
		if err != nil {
			continue
		}

		relPath, _ := filepath.Rel(rootDir, file)
		root := tree.RootNode()
		fileNode := NewFileNode(a.language, relPath, root)
		result.Nodes = append(result.Nodes, fileNode)
		analyzedFiles++
		a.extractNodes(root, content, relPath, fileNode, "", result)
		tree.Close()
	}

	return FinalizeResult(result, analyzedFiles, startedAt), nil
}

func (a *CppAnalyzer) extractNodes(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, namespace string, result *irv1.AnalysisResult) {
	for i := uint(0); i < node.ChildCount(); i++ {
		child := node.Child(i)
		if child == nil {
			continue
		}

		switch child.Kind() {
		case "namespace_definition":
			a.extractNamespace(child, content, file, fileNode, namespace, result)
		case "class_specifier":
			a.extractClass(child, content, file, fileNode, namespace, result)
		case "struct_specifier":
			a.extractStruct(child, content, file, fileNode, namespace, result)
		case "function_definition":
			a.extractFunction(child, content, file, fileNode, namespace, result)
		}
	}
}

func (a *CppAnalyzer) extractNamespace(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, parentNS string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "namespace_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if parentNS != "" {
		qualifiedName = fmt.Sprintf("%s::%s", parentNS, name)
	}

	id := generateScopedID("namespace", file, qualifiedName, node)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	nsNode := CreateNode(irv1.NodeType_NODE_TYPE_PACKAGE, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, nsNode)

	// Extract nested declarations
	body := FindChildByType(node, "declaration_list")
	if body != nil {
		a.extractNodes(body, content, file, fileNode, qualifiedName, result)
	}
}

func (a *CppAnalyzer) extractClass(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, namespace string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "type_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if namespace != "" {
		qualifiedName = fmt.Sprintf("%s::%s", namespace, name)
	}

	id := generateScopedID("class", file, qualifiedName, node)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	classNode := CreateNode(irv1.NodeType_NODE_TYPE_CLASS, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, classNode)
	AddDeclaresEdge(result, fileNode.GetId(), classNode)

	// Extract methods
	body := FindChildByType(node, "field_declaration_list")
	if body != nil {
		a.extractMethods(body, content, file, qualifiedName, id, result)
	}
}

func (a *CppAnalyzer) extractStruct(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, namespace string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "type_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if namespace != "" {
		qualifiedName = fmt.Sprintf("%s::%s", namespace, name)
	}

	id := generateScopedID("struct", file, qualifiedName, node)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	structNode := CreateNode(irv1.NodeType_NODE_TYPE_STRUCT, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, structNode)
	AddDeclaresEdge(result, fileNode.GetId(), structNode)
}

func (a *CppAnalyzer) extractFunction(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, namespace string, result *irv1.AnalysisResult) {
	declarator := FindChildByType(node, "function_declarator")
	if declarator == nil {
		return
	}

	// Get function name (could be qualified or simple identifier)
	var name string
	qualIdent := FindChildByType(declarator, "qualified_identifier")
	if qualIdent != nil {
		name = GetNodeText(qualIdent, content)
	} else {
		nameNode := FindChildByType(declarator, "identifier")
		if nameNode != nil {
			name = GetNodeText(nameNode, content)
		}
	}

	if name == "" {
		return
	}

	qualifiedName := name
	if namespace != "" && qualIdent == nil {
		qualifiedName = fmt.Sprintf("%s::%s", namespace, name)
	}

	id := generateScopedID("func", file, qualifiedName, node)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	funcNode := CreateNode(irv1.NodeType_NODE_TYPE_FUNCTION, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, funcNode)
	AddDeclaresEdge(result, fileNode.GetId(), funcNode)
}

func (a *CppAnalyzer) extractMethods(body *sitter.Node, content []byte, file, className, classID string, result *irv1.AnalysisResult) {
	for i := uint(0); i < body.ChildCount(); i++ {
		child := body.Child(i)
		if child == nil {
			continue
		}

		if child.Kind() == "function_definition" {
			declarator := FindChildByType(child, "function_declarator")
			if declarator == nil {
				continue
			}

			nameNode := FindChildByType(declarator, "field_identifier")
			if nameNode == nil {
				nameNode = FindChildByType(declarator, "identifier")
			}
			if nameNode == nil {
				continue
			}

			name := GetNodeText(nameNode, content)
			qualifiedName := fmt.Sprintf("%s::%s", className, name)
			id := generateScopedID("method", file, qualifiedName, child)

			startLine := int32(child.StartPosition().Row + 1)
			endLine := int32(child.EndPosition().Row + 1)

			methodNode := CreateNode(irv1.NodeType_NODE_TYPE_METHOD, id, name, qualifiedName, file, startLine, endLine)
			result.Nodes = append(result.Nodes, methodNode)

			edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_DEFINES, classID, id)
			result.Edges = append(result.Edges, edge)
		}
	}
}

func init() {
	analyzer.Register(NewCppAnalyzer())
}
