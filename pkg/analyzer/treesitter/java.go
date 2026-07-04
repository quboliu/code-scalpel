package treesitter

import (
	"context"
	"fmt"
	"path/filepath"
	"time"

	sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_java "github.com/tree-sitter/tree-sitter-java/bindings/go"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// JavaAnalyzer analyzes Java source code using tree-sitter.
type JavaAnalyzer struct {
	BaseAnalyzer
}

// NewJavaAnalyzer creates a new Java analyzer.
func NewJavaAnalyzer() *JavaAnalyzer {
	lang := tree_sitter_java.Language()
	return &JavaAnalyzer{
		BaseAnalyzer: BaseAnalyzer{
			language:   analyzer.LanguageJava,
			extensions: []string{".java"},
			parser:     NewParser(sitter.NewLanguage(lang)),
		},
	}
}

// Analyze performs Java code analysis.
func (a *JavaAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()
	files, err := WalkFiles(rootDir, a.extensions)
	if err != nil {
		return nil, fmt.Errorf("failed to walk files: %w", err)
	}
	parser := a.parser.Clone()
	defer parser.Close()

	result := NewAnalysisResult(a.language)

	// 跨文件去重的 package 集合（同一包出现在多个 .java 文件中，只产一个
	// Package 节点；解决 list_packages 工具调用返空导致 profile-card "数据缺失"
	// 的根因——spring-core 8000+ Method 但 0 Package）。
	seenPackages := map[string]string{}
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
		a.extractNodes(root, content, relPath, fileNode, seenPackages, result)
		tree.Close()
	}

	return FinalizeResult(result, analyzedFiles, startedAt), nil
}

func (a *JavaAnalyzer) extractNodes(root *sitter.Node, content []byte, file string, fileNode *irv1.Node, seenPackages map[string]string, result *irv1.AnalysisResult) {
	// Extract package
	var pkgName string
	var pkgID string
	pkgDecl := FindChildByType(root, "package_declaration")
	if pkgDecl != nil {
		scopedIdent := FindChildByType(pkgDecl, "scoped_identifier")
		if scopedIdent != nil {
			pkgName = GetNodeText(scopedIdent, content)
		}
	}
	if pkgName != "" {
		existing, ok := seenPackages[pkgName]
		if ok {
			pkgID = existing
		} else {
			pkgID = generateID("package", pkgName)
			pkgNode := CreateNode(irv1.NodeType_NODE_TYPE_PACKAGE, pkgID, pkgName, pkgName, "", 0, 0)
			result.Nodes = append(result.Nodes, pkgNode)
			seenPackages[pkgName] = pkgID
		}
	}

	// Extract classes（带 pkgID 用于补 PACKAGE→CLASS CONTAINS 边；
	// ADR-0004 SHACL：CONTAINS source 允许 PACKAGE，DEFINES source 不允许）
	a.extractClasses(root, content, file, fileNode, pkgName, pkgID, result)
}

func (a *JavaAnalyzer) extractClasses(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName, pkgID string, result *irv1.AnalysisResult) {
	for i := uint(0); i < node.ChildCount(); i++ {
		child := node.Child(i)
		if child == nil {
			continue
		}

		switch child.Kind() {
		case "class_declaration":
			a.extractClass(child, content, file, fileNode, pkgName, pkgID, result)
		case "interface_declaration":
			a.extractInterface(child, content, file, fileNode, pkgName, pkgID, result)
		case "enum_declaration":
			a.extractEnum(child, content, file, fileNode, pkgName, pkgID, result)
		}
	}
}

func (a *JavaAnalyzer) extractClass(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName, pkgID string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if pkgName != "" {
		qualifiedName = fmt.Sprintf("%s.%s", pkgName, name)
	}

	id := generateID("class", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	classNode := CreateNode(irv1.NodeType_NODE_TYPE_CLASS, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, classNode)
	AddDeclaresEdge(result, fileNode.GetId(), classNode)

	if pkgID != "" {
		result.Edges = append(result.Edges, CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, pkgID, id))
	}

	// Extract methods
	body := FindChildByType(node, "class_body")
	if body != nil {
		a.extractMethods(body, content, file, qualifiedName, classNode.Id, result)
	}
}

func (a *JavaAnalyzer) extractInterface(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName, pkgID string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if pkgName != "" {
		qualifiedName = fmt.Sprintf("%s.%s", pkgName, name)
	}

	id := generateID("interface", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	interfaceNode := CreateNode(irv1.NodeType_NODE_TYPE_INTERFACE, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, interfaceNode)
	AddDeclaresEdge(result, fileNode.GetId(), interfaceNode)
	if pkgID != "" {
		result.Edges = append(result.Edges, CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, pkgID, id))
	}
}

func (a *JavaAnalyzer) extractEnum(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName, pkgID string, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := name
	if pkgName != "" {
		qualifiedName = fmt.Sprintf("%s.%s", pkgName, name)
	}

	id := generateID("enum", qualifiedName)
	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	enumNode := CreateNode(irv1.NodeType_NODE_TYPE_ENUM, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, enumNode)
	AddDeclaresEdge(result, fileNode.GetId(), enumNode)
	if pkgID != "" {
		result.Edges = append(result.Edges, CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, pkgID, id))
	}
}

func (a *JavaAnalyzer) extractMethods(body *sitter.Node, content []byte, file, className, classID string, result *irv1.AnalysisResult) {
	for i := uint(0); i < body.ChildCount(); i++ {
		child := body.Child(i)
		if child == nil {
			continue
		}

		if child.Kind() == "method_declaration" || child.Kind() == "constructor_declaration" {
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

			// SHACL: class→method 走 DEFINES（成员），不是 CONTAINS（容器关系）。
			// CONTAINS source domain 不允许 CLASS（见 ADR-0004）。
			edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_DEFINES, classID, id)
			result.Edges = append(result.Edges, edge)
		}
	}
}

func init() {
	analyzer.Register(NewJavaAnalyzer())
}
