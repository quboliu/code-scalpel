package rustanalyzer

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

const (
	lspKindFile          = 1
	lspKindModule        = 2
	lspKindClass         = 5
	lspKindMethod        = 6
	lspKindField         = 8
	lspKindEnum          = 10
	lspKindInterface     = 11
	lspKindFunction      = 12
	lspKindVariable      = 13
	lspKindConstant      = 14
	lspKindEnumMember    = 22
	lspKindStruct        = 23
	lspKindTypeParameter = 26
)

var reCargoPackageName = regexp.MustCompile(`(?m)^\s*name\s*=\s*"([^"]+)"`)

type ParseResult struct {
	Nodes      []*irv1.Node
	Edges      []*irv1.Edge
	CrateName  string
	ModuleName string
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

func parseDocumentSymbols(raw json.RawMessage, rustFile, rootDir, crateName string) (*ParseResult, error) {
	var symbols []lspDocumentSymbol
	if err := json.Unmarshal(raw, &symbols); err != nil {
		log.Printf("rustanalyzer: decode document symbols %s: %v", rustFile, err)
		return nil, fmt.Errorf("decode document symbols %s: %w", rustFile, err)
	}

	moduleName := moduleNameFromPath(rustFile, rootDir)
	moduleQName := moduleQualifiedName(crateName, moduleName)
	result := &ParseResult{
		Nodes:      make([]*irv1.Node, 0),
		Edges:      make([]*irv1.Edge, 0),
		CrateName:  crateName,
		ModuleName: moduleName,
	}

	var walk func([]lspDocumentSymbol, string, int, irv1.NodeType)
	walk = func(symbols []lspDocumentSymbol, parentID string, parentKind int, parentType irv1.NodeType) {
		for _, symbol := range symbols {
			node := mapSymbolToNode(symbol, rustFile, moduleQName, parentID)
			if node == nil {
				walk(symbol.Children, parentID, parentKind, parentType)
				continue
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

func mapSymbolToNode(s lspDocumentSymbol, rustFile, moduleQName, parentID string) *irv1.Node {
	props := map[string]string{
		"file_path":    rustFile,
		"module":       moduleQName,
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
		Location:   locationForSymbol(rustFile, s),
		Properties: props,
	}

	ownerID := parentID
	if ownerID == "" {
		ownerID = "mod:" + moduleQName
	}
	ownerQName := qualifiedNameFromOwner(ownerID, moduleQName)

	switch s.Kind {
	case lspKindFile:
		node.Id = "file:" + rustFile
		node.Type = irv1.NodeType_NODE_TYPE_FILE
		node.QualifiedName = filepath.Base(rustFile)
	case lspKindModule:
		module := moduleQualifiedName(ownerQName, s.Name)
		node.Id = "mod:" + module
		node.Type = irv1.NodeType_NODE_TYPE_MODULE
		node.QualifiedName = module
	case lspKindStruct:
		node.Id = "struct:" + qualifiedPath(ownerQName, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_STRUCT
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
	case lspKindEnum:
		node.Id = "enum:" + qualifiedPath(ownerQName, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_ENUM
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
	case lspKindInterface, lspKindClass:
		node.Id = "trait:" + qualifiedPath(ownerQName, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_INTERFACE
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
	case lspKindFunction:
		node.Id = "fn:" + qualifiedPath(ownerQName, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_FUNCTION
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
	case lspKindMethod:
		node.Id = fmt.Sprintf("method:%s.%s", ownerID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_METHOD
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
	case lspKindField:
		node.Id = fmt.Sprintf("field:%s.%s", ownerID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_FIELD
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
	case lspKindVariable:
		if parentID == "" {
			node.Id = "static:" + qualifiedPath(moduleQName, s.Name)
			node.QualifiedName = qualifiedPath(moduleQName, s.Name)
		} else {
			node.Id = fmt.Sprintf("var:%s.%s", ownerID, s.Name)
			node.QualifiedName = qualifiedPath(ownerQName, s.Name)
		}
		node.Type = irv1.NodeType_NODE_TYPE_VARIABLE
	case lspKindConstant, lspKindEnumMember:
		node.Id = fmt.Sprintf("const:%s.%s", ownerID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_CONSTANT
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
		if s.Kind == lspKindEnumMember {
			props["is_enum_member"] = "true"
		}
	case lspKindTypeParameter:
		if parentID == "" {
			return nil
		}
		node.Id = fmt.Sprintf("typeparam:%s::%s", parentID, s.Name)
		node.Type = irv1.NodeType_NODE_TYPE_TYPE_PARAM
		node.QualifiedName = qualifiedPath(ownerQName, s.Name)
		props["entity_kind"] = "type_param"
	default:
		log.Printf("rustanalyzer: skip unsupported DocumentSymbol kind=%d name=%q file=%s", s.Kind, s.Name, rustFile)
		return nil
	}

	return node
}

func crateNameFromCargo(rootDir string) string {
	contents, err := os.ReadFile(filepath.Join(rootDir, "Cargo.toml"))
	if err != nil {
		return "crate"
	}
	matches := reCargoPackageName.FindSubmatch(contents)
	if len(matches) < 2 {
		return "crate"
	}
	return strings.ReplaceAll(strings.TrimSpace(string(matches[1])), "-", "_")
}

func fileNode(rustFile, rootDir, crateName string) *irv1.Node {
	relPath := relativePath(rootDir, rustFile)
	return &irv1.Node{
		Id:            "file:" + rustFile,
		Type:          irv1.NodeType_NODE_TYPE_FILE,
		Name:          filepath.Base(rustFile),
		QualifiedName: relPath,
		Location:      &irv1.Location{FilePath: relPath},
		Properties: map[string]string{
			"file_path": rustFile,
			"crate":     crateName,
		},
	}
}

func moduleNodeFromFile(rustFile, rootDir, crateName string) *irv1.Node {
	moduleName := moduleNameFromPath(rustFile, rootDir)
	moduleQName := moduleQualifiedName(crateName, moduleName)
	relPath := relativePath(rootDir, rustFile)
	name := crateName
	if moduleName != "" {
		parts := strings.Split(moduleName, "::")
		name = parts[len(parts)-1]
	}
	return &irv1.Node{
		Id:            "mod:" + moduleQName,
		Type:          irv1.NodeType_NODE_TYPE_MODULE,
		Name:          name,
		QualifiedName: moduleQName,
		Location:      &irv1.Location{FilePath: relPath},
		Properties: map[string]string{
			"file_path": rustFile,
			"crate":     crateName,
			"module":    moduleQName,
		},
	}
}

func moduleNameFromPath(rustFile, rootDir string) string {
	rel, err := filepath.Rel(rootDir, rustFile)
	if err != nil {
		rel = rustFile
	}
	rel = filepath.ToSlash(rel)
	rel = strings.TrimPrefix(rel, "src/")
	rel = strings.TrimSuffix(rel, ".rs")
	switch rel {
	case "lib":
		return ""
	case "main":
		return "main"
	}
	if strings.HasSuffix(rel, "/mod") {
		rel = strings.TrimSuffix(rel, "/mod")
	}
	if rel == "." || rel == "/" {
		return ""
	}
	return strings.ReplaceAll(rel, "/", "::")
}

func moduleQualifiedName(crateName, moduleName string) string {
	if crateName == "" {
		crateName = "crate"
	}
	if moduleName == "" {
		return crateName
	}
	return crateName + "::" + strings.Trim(moduleName, ":")
}

func qualifiedPath(ownerQName, name string) string {
	if ownerQName == "" {
		return name
	}
	if name == "" {
		return ownerQName
	}
	return ownerQName + "::" + name
}

func qualifiedNameFromOwner(ownerID, moduleQName string) string {
	if ownerID == "" {
		return moduleQName
	}
	for _, prefix := range []string{"mod:", "struct:", "enum:", "trait:", "fn:"} {
		if strings.HasPrefix(ownerID, prefix) {
			return strings.TrimPrefix(ownerID, prefix)
		}
	}
	if strings.HasPrefix(ownerID, "method:") {
		return strings.TrimPrefix(ownerID, "method:")
	}
	return moduleQName
}

func relativePath(rootDir, rustFile string) string {
	rel, err := filepath.Rel(rootDir, rustFile)
	if err != nil {
		return filepath.ToSlash(rustFile)
	}
	return filepath.ToSlash(rel)
}

func locationForSymbol(rustFile string, s lspDocumentSymbol) *irv1.Location {
	return &irv1.Location{
		FilePath:    rustFile,
		StartLine:   int32(s.Range.Start.Line + 1),
		StartColumn: int32(s.Range.Start.Character + 1),
		EndLine:     int32(s.Range.End.Line + 1),
		EndColumn:   int32(s.Range.End.Character + 1),
	}
}

func isDocumentSymbolContainer(kind int) bool {
	switch kind {
	case lspKindModule, lspKindStruct, lspKindEnum, lspKindInterface, lspKindClass, lspKindFunction, lspKindMethod:
		return true
	default:
		return false
	}
}

func pickContainerEdge(parentKind, childKind int) irv1.EdgeType {
	switch parentKind {
	case lspKindModule:
		if isTypeSymbolKind(childKind) || childKind == lspKindModule {
			return irv1.EdgeType_EDGE_TYPE_CONTAINS
		}
		if isMemberSymbolKind(childKind) {
			return irv1.EdgeType_EDGE_TYPE_DEFINES
		}
	case lspKindStruct, lspKindInterface, lspKindClass, lspKindEnum:
		if isTypeSymbolKind(childKind) || childKind == lspKindModule {
			return irv1.EdgeType_EDGE_TYPE_CONTAINS
		}
		if isMemberSymbolKind(childKind) {
			return irv1.EdgeType_EDGE_TYPE_DEFINES
		}
	case lspKindFunction, lspKindMethod:
		if childKind == lspKindVariable || childKind == lspKindTypeParameter {
			return irv1.EdgeType_EDGE_TYPE_DEFINES
		}
	}
	return irv1.EdgeType_EDGE_TYPE_UNSPECIFIED
}

func isTypeSymbolKind(kind int) bool {
	switch kind {
	case lspKindStruct, lspKindEnum, lspKindInterface, lspKindClass:
		return true
	default:
		return false
	}
}

func isMemberSymbolKind(kind int) bool {
	switch kind {
	case lspKindMethod, lspKindField, lspKindFunction, lspKindVariable, lspKindConstant, lspKindEnumMember, lspKindTypeParameter:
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
