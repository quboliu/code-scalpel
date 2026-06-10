package javajdt

import (
	"context"
	"encoding/json"
	"log"
	"path/filepath"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

type lspTypeHierarchyItem struct {
	Name           string          `json:"name"`
	Kind           int             `json:"kind"`
	URI            string          `json:"uri"`
	Range          lspRange        `json:"range"`
	SelectionRange lspRange        `json:"selectionRange"`
	Detail         string          `json:"detail,omitempty"`
	Data           json.RawMessage `json:"data,omitempty"`
}

// fetchTypeHierarchy emits IMPLEMENTS/EXTENDS edges from LSP typeHierarchy supertypes.
func fetchTypeHierarchy(ctx context.Context, client *lsp.Client, javaFile string, classNode *irv1.Node, lineStart, charStart int) ([]*irv1.Edge, error) {
	if client == nil || classNode == nil {
		return nil, nil
	}

	fileURI, err := pathToFileURI(javaFile)
	if err != nil {
		log.Printf("javajdt: typeHierarchy uri %s: %v", javaFile, err)
		return nil, nil
	}

	reqCtx, cancelReq := lspTimeoutContext(ctx)
	rawPrepare, err := client.Request(reqCtx, "textDocument/prepareTypeHierarchy", map[string]any{
		"textDocument": map[string]any{"uri": fileURI},
		"position": map[string]int{
			"line":      maxInt(lineStart-1, 0),
			"character": maxInt(charStart-1, 0),
		},
	})
	cancelReq()
	if err != nil {
		log.Printf("javajdt: prepareTypeHierarchy %s %s: %v", javaFile, classNode.Id, err)
		return nil, nil
	}

	var items []lspTypeHierarchyItem
	if err := json.Unmarshal(rawPrepare, &items); err != nil {
		log.Printf("javajdt: decode prepareTypeHierarchy %s %s: %v", javaFile, classNode.Id, err)
		return nil, nil
	}
	if len(items) == 0 {
		return nil, nil
	}

	superCtx, cancelSuper := lspTimeoutContext(ctx)
	rawSupers, err := client.Request(superCtx, "textDocument/typeHierarchy/supertypes", map[string]any{
		"item": items[0],
	})
	cancelSuper()
	if err != nil {
		log.Printf("javajdt: typeHierarchy supertypes %s %s: %v", javaFile, classNode.Id, err)
		return nil, nil
	}

	var supers []lspTypeHierarchyItem
	if err := json.Unmarshal(rawSupers, &supers); err != nil {
		log.Printf("javajdt: decode typeHierarchy supertypes %s %s: %v", javaFile, classNode.Id, err)
		return nil, nil
	}

	edges := make([]*irv1.Edge, 0, len(supers))
	for i := range supers {
		super := supers[i]
		edgeType, ok := typeHierarchyEdgeType(classNode.Type, super.Kind)
		if !ok {
			continue
		}
		edges = append(edges, staticEdge(classNode.Id, typeHierarchyTargetID(classNode, super), edgeType))
	}

	return edges, nil
}

func typeHierarchyEdgeType(sourceType irv1.NodeType, superKind int) (irv1.EdgeType, bool) {
	switch superKind {
	case lspKindInterface:
		if sourceType == irv1.NodeType_NODE_TYPE_INTERFACE {
			return irv1.EdgeType_EDGE_TYPE_EXTENDS, true
		}
		if sourceType == irv1.NodeType_NODE_TYPE_CLASS {
			return irv1.EdgeType_EDGE_TYPE_IMPLEMENTS, true
		}
	case lspKindClass:
		if sourceType == irv1.NodeType_NODE_TYPE_CLASS {
			return irv1.EdgeType_EDGE_TYPE_EXTENDS, true
		}
	}
	return irv1.EdgeType_EDGE_TYPE_UNSPECIFIED, false
}

func typeHierarchyTargetID(sourceNode *irv1.Node, item lspTypeHierarchyItem) string {
	qualified := qualifiedTypeHierarchyName(sourceNode, item)
	switch item.Kind {
	case lspKindInterface:
		return "iface:" + qualified
	case lspKindEnum:
		return "enum:" + qualified
	default:
		return "class:" + qualified
	}
}

func qualifiedTypeHierarchyName(sourceNode *irv1.Node, item lspTypeHierarchyItem) string {
	name := strings.TrimSpace(item.Name)
	if name == "" {
		name = strings.TrimSpace(item.Detail)
	}
	if strings.Contains(name, ".") {
		return name
	}

	detail := strings.TrimSpace(item.Detail)
	detail = strings.TrimPrefix(detail, "package ")
	detail = strings.TrimSuffix(detail, ";")
	if detail != "" {
		if strings.HasSuffix(detail, "."+name) {
			return detail
		}
		if !strings.Contains(detail, " ") && strings.Contains(detail, ".") {
			return detail + "." + name
		}
	}

	if sourceNode != nil {
		if pkg := packageFromQualifiedName(sourceNode.QualifiedName); pkg != "" {
			return pkg + "." + name
		}
	}

	if item.URI != "" {
		base := strings.TrimSuffix(filepath.Base(item.URI), filepath.Ext(item.URI))
		if base != "" && base != "." && base != "/" {
			return base
		}
	}
	return name
}

func packageFromQualifiedName(qualified string) string {
	if idx := strings.LastIndex(qualified, "."); idx > 0 {
		return qualified[:idx]
	}
	return ""
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
