package treesitter

import (
	"context"
	"fmt"
	"path/filepath"

	sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_python "github.com/tree-sitter/tree-sitter-python/bindings/go"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// PythonAnalyzer analyzes Python source code using tree-sitter.
type PythonAnalyzer struct {
	BaseAnalyzer
}

// NewPythonAnalyzer creates a new Python analyzer.
func NewPythonAnalyzer() *PythonAnalyzer {
	lang := tree_sitter_python.Language()
	return &PythonAnalyzer{
		BaseAnalyzer: BaseAnalyzer{
			language:   analyzer.LanguagePython,
			extensions: []string{".py"},
			parser:     NewParser(sitter.NewLanguage(lang)),
		},
	}
}

// Analyze performs Python code analysis.
func (a *PythonAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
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
		moduleName := getModuleName(relPath)

		// Create module node
		moduleID := generateID("module", moduleName)
		moduleNode := CreateNode(irv1.NodeType_NODE_TYPE_PACKAGE, moduleID, moduleName, moduleName, relPath, 1, int32(tree.RootNode().EndPosition().Row+1))
		result.Nodes = append(result.Nodes, moduleNode)

		a.extractNodes(tree.RootNode(), content, relPath, moduleName, moduleID, result)
		tree.Close()
	}

	return result, nil
}

func (a *PythonAnalyzer) extractNodes(root *sitter.Node, content []byte, file, moduleName, moduleID string, result *irv1.AnalysisResult) {
	for i := uint(0); i < root.ChildCount(); i++ {
		child := root.Child(i)
		if child == nil {
			continue
		}

		switch child.Kind() {
		case "function_definition":
			a.extractFunction(child, content, file, moduleName, moduleID, result)
		case "class_definition":
			a.extractClass(child, content, file, moduleName, moduleID, result)
		}
	}
}

func (a *PythonAnalyzer) extractFunction(node *sitter.Node, content []byte, file, moduleName, moduleID string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := fmt.Sprintf("%s.%s", moduleName, name)
	id := generateID("func", qualifiedName)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	funcNode := CreateNode(irv1.NodeType_NODE_TYPE_FUNCTION, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, funcNode)

	edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, moduleID, id)
	result.Edges = append(result.Edges, edge)
}

func (a *PythonAnalyzer) extractClass(node *sitter.Node, content []byte, file, moduleName, moduleID string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := fmt.Sprintf("%s.%s", moduleName, name)
	id := generateID("class", qualifiedName)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	classNode := CreateNode(irv1.NodeType_NODE_TYPE_CLASS, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, classNode)

	edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, moduleID, id)
	result.Edges = append(result.Edges, edge)

	// Extract methods
	body := FindChildByType(node, "block")
	if body != nil {
		a.extractMethods(body, content, file, qualifiedName, id, result)
	}
}

func (a *PythonAnalyzer) extractMethods(body *sitter.Node, content []byte, file, className, classID string, result *irv1.AnalysisResult) {
	for i := uint(0); i < body.ChildCount(); i++ {
		child := body.Child(i)
		if child == nil || child.Kind() != "function_definition" {
			continue
		}

		nameNode := FindChildByType(child, "identifier")
		if nameNode == nil {
			continue
		}

		name := GetNodeText(nameNode, content)
		qualifiedName := fmt.Sprintf("%s.%s", className, name)
		id := generateID("method", qualifiedName)

		startLine := int32(child.StartPosition().Row + 1)
		endLine := int32(child.EndPosition().Row + 1)

		methodNode := CreateNode(irv1.NodeType_NODE_TYPE_METHOD, id, name, qualifiedName, file, startLine, endLine)
		result.Nodes = append(result.Nodes, methodNode)

		edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, classID, id)
		result.Edges = append(result.Edges, edge)
	}
}

func getModuleName(filePath string) string {
	// Convert path/to/file.py to path.to.file
	name := filepath.Base(filePath)
	name = name[:len(name)-len(filepath.Ext(name))]
	dir := filepath.Dir(filePath)
	if dir != "." {
		return filepath.Join(dir, name)
	}
	return name
}

func init() {
	analyzer.Register(NewPythonAnalyzer())
}
