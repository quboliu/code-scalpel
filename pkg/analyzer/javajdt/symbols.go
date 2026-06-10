package javajdt

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var rePackageDecl = regexp.MustCompile(`(?m)^\s*package\s+([\w.]+)\s*;`)

const (
	lspKindFile          = 1
	lspKindModule        = 2
	lspKindNamespace     = 3
	lspKindPackage       = 4
	lspKindClass         = 5
	lspKindMethod        = 6
	lspKindProperty      = 7
	lspKindField         = 8
	lspKindConstructor   = 9
	lspKindEnum          = 10
	lspKindInterface     = 11
	lspKindFunction      = 12
	lspKindVariable      = 13
	lspKindConstant      = 14
	lspKindEnumMember    = 22
	lspKindTypeParameter = 26
)

type ParseResult struct {
	Nodes       []*irv1.Node
	Edges       []*irv1.Edge
	PackageName string
}

type lspDocumentSymbol struct {
	Name           string              `json:"name"`
	Detail         string              `json:"detail,omitempty"`
	Kind           int                 `json:"kind"`
	Range          lspRange            `json:"range"`
	SelectionRange lspRange            `json:"selectionRange"`
	Children       []lspDocumentSymbol `json:"children,omitempty"`
}

type lspRange struct {
	Start lspPos `json:"start"`
	End   lspPos `json:"end"`
}

type lspPos struct {
	Line      int `json:"line"`
	Character int `json:"character"`
}

func parseDocumentSymbols(raw json.RawMessage, javaFile, rootDir string) (*ParseResult, error) {
	var symbols []lspDocumentSymbol
	if err := json.Unmarshal(raw, &symbols); err != nil {
		log.Printf("javajdt: decode document symbols %s: %v", javaFile, err)
		return nil, fmt.Errorf("decode document symbols %s: %w", javaFile, err)
	}

	result := &ParseResult{
		Nodes:       make([]*irv1.Node, 0),
		Edges:       make([]*irv1.Edge, 0),
		PackageName: derivePackageName(javaFile, rootDir),
	}

	var walk func([]lspDocumentSymbol, string, int, irv1.NodeType)
	walk = func(symbols []lspDocumentSymbol, parentID string, parentKind int, parentType irv1.NodeType) {
		for i := range symbols {
			symbol := symbols[i]
			node := mapSymbolToNode(symbol, javaFile, result.PackageName, parentID)
			if node == nil {
				walk(symbol.Children, parentID, parentKind, parentType)
				continue
			}
			if symbol.Kind == lspKindVariable && parentType == irv1.NodeType_NODE_TYPE_METHOD {
				node = parameterNode(symbol, javaFile, parentID)
			}
			if parentID != "" {
				node.Properties["parent_id"] = parentID
			}
			result.Nodes = append(result.Nodes, node)

			if parentID != "" {
				if edgeType := pickContainerEdge(parentKind, symbol.Kind); edgeType != irv1.EdgeType_EDGE_TYPE_UNSPECIFIED {
					result.Edges = append(result.Edges, staticEdge(parentID, node.Id, edgeType))
				}
				if symbol.Kind == lspKindTypeParameter {
					result.Edges = append(result.Edges, staticEdge(node.Id, parentID, irv1.EdgeType_EDGE_TYPE_TYPE_PARAM_OF))
				}
			}

			childParentID := parentID
			childParentKind := parentKind
			childParentType := parentType
			if isDocumentSymbolContainer(symbol.Kind) {
				childParentID = node.Id
				childParentKind = symbol.Kind
				childParentType = node.Type
			}
			walk(symbol.Children, childParentID, childParentKind, childParentType)
		}
	}
	walk(symbols, "", 0, irv1.NodeType_NODE_TYPE_UNSPECIFIED)

	return result, nil
}

func mapSymbolToNode(s lspDocumentSymbol, javaFile, pkgName, parentID string) *irv1.Node {
	props := map[string]string{
		"file_path":    javaFile,
		"line_start":   strconv.Itoa(s.Range.Start.Line + 1),
		"line_end":     strconv.Itoa(s.Range.End.Line + 1),
		"column_start": strconv.Itoa(s.Range.Start.Character + 1),
		"column_end":   strconv.Itoa(s.Range.End.Character + 1),
	}
	if s.Detail != "" {
		props["detail"] = s.Detail
	}

	node := &irv1.Node{
		Name:       s.Name,
		Location:   locationForSymbol(javaFile, s),
		Properties: props,
	}

	switch s.Kind {
	case lspKindFile:
		node.Id = "file:" + javaFile
		node.Type = irv1.NodeType_NODE_TYPE_FILE
		node.QualifiedName = filepath.Base(javaFile)
	case lspKindModule:
		return moduleNodeFromSymbol(s, javaFile)
	case lspKindNamespace, lspKindPackage:
		name := s.Name
		if name == "" {
			name = pkgName
		}
		node.Id = "pkg:" + name
		node.Type = irv1.NodeType_NODE_TYPE_PACKAGE
		node.QualifiedName = name
	case lspKindClass:
		node.Id = "class:" + qualifiedName(pkgName, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_CLASS
		node.QualifiedName = qualifiedName(pkgName, s.Name)
	case lspKindInterface:
		node.Id = "iface:" + qualifiedName(pkgName, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_INTERFACE
		node.QualifiedName = qualifiedName(pkgName, s.Name)
	case lspKindEnum:
		node.Id = "enum:" + qualifiedName(pkgName, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_ENUM
		node.QualifiedName = qualifiedName(pkgName, s.Name)
	case lspKindMethod, lspKindConstructor, lspKindFunction:
		node.Id = fmt.Sprintf("method:%s.%s", parentID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_METHOD
		node.QualifiedName = qualifiedNameFromParent(parentID, s.Name)
		if s.Kind == lspKindConstructor {
			props["is_constructor"] = "true"
		}
	case lspKindProperty, lspKindField:
		node.Id = fmt.Sprintf("field:%s.%s", parentID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_FIELD
		node.QualifiedName = qualifiedNameFromParent(parentID, s.Name)
	case lspKindVariable:
		node.Id = fmt.Sprintf("var:%s.%s", parentID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_VARIABLE
		node.QualifiedName = qualifiedNameFromParent(parentID, s.Name)
	case lspKindConstant:
		node.Id = fmt.Sprintf("const:%s.%s", parentID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_CONSTANT
		node.QualifiedName = qualifiedNameFromParent(parentID, s.Name)
	case lspKindEnumMember:
		node.Id = fmt.Sprintf("const:%s.%s", parentID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_CONSTANT
		node.QualifiedName = qualifiedNameFromParent(parentID, s.Name)
		props["is_enum_member"] = "true"
	case lspKindTypeParameter:
		if parentID == "" {
			return nil
		}
		node.Id = fmt.Sprintf("typeparam:%s.%s", parentID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_TYPE_PARAM
		node.QualifiedName = qualifiedNameFromParent(parentID, s.Name)
		props["entity_kind"] = "type_param"
	default:
		log.Printf("javajdt: skip unsupported DocumentSymbol kind=%d name=%q file=%s", s.Kind, s.Name, javaFile)
		return nil
	}

	return node
}

func packageNameFromPath(javaFile, rootDir string) string {
	rel, err := filepath.Rel(rootDir, javaFile)
	if err != nil {
		return ""
	}
	dir := filepath.Dir(filepath.ToSlash(rel))
	if dir == "." || dir == "/" {
		return ""
	}
	return strings.ReplaceAll(dir, "/", ".")
}

// packageNameFromSource reads the source file and extracts `package X;` declaration.
// Returns empty string if no package declaration is found.
func packageNameFromSource(javaFile string) string {
	contents, err := os.ReadFile(javaFile)
	if err != nil {
		return ""
	}
	m := rePackageDecl.FindSubmatch(contents)
	if len(m) < 2 {
		return ""
	}
	return strings.TrimSpace(string(m[1]))
}

// derivePackageName prefers source-based parsing (authoritative) over path-based
// (heuristic; only works when fixture mirrors com/example/X.java layout).
func derivePackageName(javaFile, rootDir string) string {
	if pkg := packageNameFromSource(javaFile); pkg != "" {
		return pkg
	}
	return packageNameFromPath(javaFile, rootDir)
}

func relativePath(rootDir, javaFile string) string {
	rel, err := filepath.Rel(rootDir, javaFile)
	if err != nil {
		return filepath.ToSlash(javaFile)
	}
	return filepath.ToSlash(rel)
}

func qualifiedName(pkgName, name string) string {
	if pkgName == "" {
		return name
	}
	return pkgName + "." + name
}

func qualifiedNameFromParent(parentID, name string) string {
	if parentID == "" {
		return name
	}
	return parentID + "." + name
}

func locationForSymbol(javaFile string, s lspDocumentSymbol) *irv1.Location {
	return &irv1.Location{
		FilePath:    javaFile,
		StartLine:   int32(s.Range.Start.Line + 1),
		StartColumn: int32(s.Range.Start.Character + 1),
		EndLine:     int32(s.Range.End.Line + 1),
		EndColumn:   int32(s.Range.End.Character + 1),
	}
}

func parameterNode(s lspDocumentSymbol, javaFile, parentID string) *irv1.Node {
	props := map[string]string{
		"file_path":    javaFile,
		"line_start":   strconv.Itoa(s.Range.Start.Line + 1),
		"line_end":     strconv.Itoa(s.Range.End.Line + 1),
		"column_start": strconv.Itoa(s.Range.Start.Character + 1),
		"column_end":   strconv.Itoa(s.Range.End.Character + 1),
	}
	return &irv1.Node{
		Id:            fmt.Sprintf("param:%s.%s", parentID, s.Name),
		Type:          irv1.NodeType_NODE_TYPE_PARAMETER,
		Name:          s.Name,
		QualifiedName: qualifiedNameFromParent(parentID, s.Name),
		Location:      locationForSymbol(javaFile, s),
		Properties:    props,
	}
}

func isDocumentSymbolContainer(kind int) bool {
	switch kind {
	case lspKindClass, lspKindEnum, lspKindInterface, lspKindMethod, lspKindConstructor, lspKindFunction:
		return true
	default:
		return false
	}
}

func pickContainerEdge(parentKind, childKind int) irv1.EdgeType {
	switch parentKind {
	case lspKindClass:
		if isTypeSymbolKind(childKind) {
			return irv1.EdgeType_EDGE_TYPE_CONTAINS
		}
		if isMemberSymbolKind(childKind) {
			return irv1.EdgeType_EDGE_TYPE_DEFINES
		}
	case lspKindInterface:
		if childKind == lspKindMethod || childKind == lspKindFunction {
			return irv1.EdgeType_EDGE_TYPE_DEFINES
		}
		if isTypeSymbolKind(childKind) {
			return irv1.EdgeType_EDGE_TYPE_CONTAINS
		}
	case lspKindEnum:
		if isTypeSymbolKind(childKind) {
			return irv1.EdgeType_EDGE_TYPE_CONTAINS
		}
		if isMemberSymbolKind(childKind) || childKind == lspKindConstant || childKind == lspKindEnumMember {
			return irv1.EdgeType_EDGE_TYPE_DEFINES
		}
	}
	return irv1.EdgeType_EDGE_TYPE_UNSPECIFIED
}

func isTypeSymbolKind(kind int) bool {
	switch kind {
	case lspKindClass, lspKindInterface, lspKindEnum:
		return true
	default:
		return false
	}
}

func isMemberSymbolKind(kind int) bool {
	switch kind {
	case lspKindMethod, lspKindProperty, lspKindField, lspKindConstructor, lspKindFunction, lspKindConstant, lspKindEnumMember:
		return true
	default:
		return false
	}
}

func staticEdge(sourceID, targetID string, edgeType irv1.EdgeType) *irv1.Edge {
	return &irv1.Edge{
		SourceId:   sourceID,
		TargetId:   targetID,
		Type:       edgeType,
		Properties: map[string]string{"provenance": "static"},
	}
}
