package treesitter

import (
	"context"
	"fmt"
	"path/filepath"
	"time"

	sitter "github.com/tree-sitter/go-tree-sitter"
	tree_sitter_go "github.com/tree-sitter/tree-sitter-go/bindings/go"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// GoAnalyzer analyzes Go source code using tree-sitter.
type GoAnalyzer struct {
	BaseAnalyzer
}

// NewGoAnalyzer creates a new Go analyzer.
func NewGoAnalyzer() *GoAnalyzer {
	lang := tree_sitter_go.Language()
	return &GoAnalyzer{
		BaseAnalyzer: BaseAnalyzer{
			language:   analyzer.LanguageGo,
			extensions: []string{".go"},
			parser:     NewParser(sitter.NewLanguage(lang)),
		},
	}
}

// Analyze performs Go code analysis.
func (a *GoAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()
	files, err := WalkFiles(rootDir, a.extensions)
	if err != nil {
		return nil, fmt.Errorf("failed to walk files: %w", err)
	}
	parser := a.parser.Clone()
	defer parser.Close()

	result := NewAnalysisResult(a.language)
	packages := make(map[string]*irv1.Node)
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
		a.extractNodes(root, content, relPath, fileNode, result, packages)
		tree.Close()
	}

	return FinalizeResult(result, analyzedFiles, startedAt), nil
}

func (a *GoAnalyzer) extractNodes(root *sitter.Node, content []byte, file string, fileNode *irv1.Node, result *irv1.AnalysisResult, packages map[string]*irv1.Node) {
	// Extract package
	pkgClause := FindChildByType(root, "package_clause")
	var pkgName string
	pkgDir := filepath.Dir(file)
	if pkgDir == "" {
		pkgDir = "."
	}
	var pkgNode *irv1.Node

	if pkgClause != nil {
		pkgIdent := FindChildByType(pkgClause, "package_identifier")
		if pkgIdent != nil {
			pkgName = GetNodeText(pkgIdent, content)
			pkgKey := fmt.Sprintf("%s@%s", pkgName, pkgDir)
			if existing, ok := packages[pkgKey]; ok {
				pkgNode = existing
			} else {
				pkgID := generateID("pkg", pkgKey)
				pkgNode = CreateNode(irv1.NodeType_NODE_TYPE_PACKAGE, pkgID, pkgName, pkgKey, file, 1, 1)
				packages[pkgKey] = pkgNode
				result.Nodes = append(result.Nodes, pkgNode)
			}
		}
	}

	// Extract functions and methods
	pkgKey := pkgName
	if pkgName != "" {
		pkgKey = fmt.Sprintf("%s@%s", pkgName, pkgDir)
	}
	a.extractDeclarations(root, content, file, fileNode, pkgKey, pkgNode, result)
}

func (a *GoAnalyzer) extractDeclarations(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName string, pkgNode *irv1.Node, result *irv1.AnalysisResult) {
	for i := uint(0); i < node.ChildCount(); i++ {
		child := node.Child(i)
		if child == nil {
			continue
		}

		kind := child.Kind()
		switch kind {
		case "function_declaration":
			a.extractFunction(child, content, file, fileNode, pkgName, pkgNode, result)
		case "method_declaration":
			a.extractMethod(child, content, file, fileNode, pkgName, pkgNode, result)
		case "type_declaration":
			a.extractTypeDecl(child, content, file, fileNode, pkgName, pkgNode, result)
		}
	}
}

func (a *GoAnalyzer) extractFunction(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName string, pkgNode *irv1.Node, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)
	qualifiedName := fmt.Sprintf("%s.%s", pkgName, name)
	id := generateID("func", qualifiedName)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	funcNode := CreateNode(irv1.NodeType_NODE_TYPE_FUNCTION, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, funcNode)
	AddDeclaresEdge(result, fileNode.GetId(), funcNode)

	if pkgNode != nil {
		edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, pkgNode.Id, id)
		result.Edges = append(result.Edges, edge)
	}
}

func (a *GoAnalyzer) extractMethod(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName string, pkgNode *irv1.Node, result *irv1.AnalysisResult) {
	nameNode := FindChildByType(node, "field_identifier")
	if nameNode == nil {
		return
	}

	name := GetNodeText(nameNode, content)

	// Get receiver type
	receiver := FindChildByType(node, "parameter_list")
	receiverType := ""
	if receiver != nil {
		typeNode := FindChildByType(receiver, "type_identifier")
		if typeNode != nil {
			receiverType = GetNodeText(typeNode, content)
		}
	}

	qualifiedName := fmt.Sprintf("%s.%s.%s", pkgName, receiverType, name)
	id := generateID("method", qualifiedName)

	startLine := int32(node.StartPosition().Row + 1)
	endLine := int32(node.EndPosition().Row + 1)

	methodNode := CreateNode(irv1.NodeType_NODE_TYPE_METHOD, id, name, qualifiedName, file, startLine, endLine)
	result.Nodes = append(result.Nodes, methodNode)
	AddDeclaresEdge(result, fileNode.GetId(), methodNode)
}

func (a *GoAnalyzer) extractTypeDecl(node *sitter.Node, content []byte, file string, fileNode *irv1.Node, pkgName string, pkgNode *irv1.Node, result *irv1.AnalysisResult) {
	specs := FindChildrenByType(node, "type_spec")
	for _, spec := range specs {
		nameNode := FindChildByType(spec, "type_identifier")
		if nameNode == nil {
			continue
		}

		name := GetNodeText(nameNode, content)
		qualifiedName := fmt.Sprintf("%s.%s", pkgName, name)

		// Determine type (struct or interface)
		nodeType := irv1.NodeType_NODE_TYPE_STRUCT
		if FindChildByType(spec, "interface_type") != nil {
			nodeType = irv1.NodeType_NODE_TYPE_INTERFACE
		}

		id := generateID("type", qualifiedName)
		startLine := int32(spec.StartPosition().Row + 1)
		endLine := int32(spec.EndPosition().Row + 1)

		typeNode := CreateNode(nodeType, id, name, qualifiedName, file, startLine, endLine)
		result.Nodes = append(result.Nodes, typeNode)
		AddDeclaresEdge(result, fileNode.GetId(), typeNode)

		if pkgNode != nil {
			edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, pkgNode.Id, id)
			result.Edges = append(result.Edges, edge)
		}

		// Extract struct fields
		if nodeType == irv1.NodeType_NODE_TYPE_STRUCT {
			structType := FindChildByType(spec, "struct_type")
			if structType != nil {
				fieldList := FindChildByType(structType, "field_declaration_list")
				if fieldList != nil {
					fields := FindChildrenByType(fieldList, "field_declaration")
					for _, fieldNode := range fields {
						a.extractFieldDecl(fieldNode, content, file, pkgName, name, id, result)
					}
				}
			}
		}
	}
}

func (a *GoAnalyzer) extractFieldDecl(node *sitter.Node, content []byte, file, pkgName, structName, structNodeID string, result *irv1.AnalysisResult) {
	// A field_declaration may have one or more field_identifier children (named fields)
	// or a single type_identifier for embedded fields.
	fieldNames := FindChildrenByType(node, "field_identifier")

	if len(fieldNames) > 0 {
		// Named field(s): e.g., "Name string" or "X, Y int"
		for _, fn := range fieldNames {
			name := GetNodeText(fn, content)
			qualifiedName := fmt.Sprintf("%s.%s.%s", pkgName, structName, name)
			fieldID := generateID("field", qualifiedName)
			startLine := int32(node.StartPosition().Row + 1)
			endLine := int32(node.EndPosition().Row + 1)

			fieldNode := CreateNode(irv1.NodeType_NODE_TYPE_FIELD, fieldID, name, qualifiedName, file, startLine, endLine)
			result.Nodes = append(result.Nodes, fieldNode)

			edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, structNodeID, fieldID)
			result.Edges = append(result.Edges, edge)
		}
	} else {
		// Embedded field: the type itself is the field (e.g., "sync.Mutex" or "*io.Reader")
		// Look for type_identifier or qualified_type
		var embeddedName string
		if ti := FindChildByType(node, "type_identifier"); ti != nil {
			embeddedName = GetNodeText(ti, content)
		} else if qt := FindChildByType(node, "qualified_type"); qt != nil {
			embeddedName = GetNodeText(qt, content)
		} else if pt := FindChildByType(node, "pointer_type"); pt != nil {
			embeddedName = GetNodeText(pt, content)
		}
		if embeddedName == "" {
			return
		}

		qualifiedName := fmt.Sprintf("%s.%s.%s", pkgName, structName, embeddedName)
		fieldID := generateID("field", qualifiedName)
		startLine := int32(node.StartPosition().Row + 1)
		endLine := int32(node.EndPosition().Row + 1)

		fieldNode := CreateNode(irv1.NodeType_NODE_TYPE_FIELD, fieldID, embeddedName, qualifiedName, file, startLine, endLine)
		fieldNode.Properties["embedded"] = "true"
		result.Nodes = append(result.Nodes, fieldNode)

		edge := CreateEdge(irv1.EdgeType_EDGE_TYPE_CONTAINS, structNodeID, fieldID)
		result.Edges = append(result.Edges, edge)
	}
}

func init() {
	// Go's default registry key is owned by the SSA analyzer. The Tree-sitter
	// Go analyzer is constructed explicitly by graded fallback adapters so it
	// cannot accidentally replace the high-fidelity analyzer during init order.
}
