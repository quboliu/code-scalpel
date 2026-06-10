package javajdt

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

type lspCallHierarchyItem struct {
	Name           string          `json:"name"`
	Kind           int             `json:"kind"`
	Detail         string          `json:"detail,omitempty"`
	URI            string          `json:"uri"`
	Range          lspRange        `json:"range"`
	SelectionRange lspRange        `json:"selectionRange"`
	Data           json.RawMessage `json:"data,omitempty"`
}

type lspOutgoingCall struct {
	To         lspCallHierarchyItem `json:"to"`
	FromRanges []lspRange           `json:"fromRanges"`
}

// fetchOutgoingCalls emits CALLS edges from LSP callHierarchy outgoing calls.
func fetchOutgoingCalls(ctx context.Context, client *lsp.Client, javaFile string, method *irv1.Node, line, col int) ([]*irv1.Edge, error) {
	if client == nil || method == nil {
		return nil, nil
	}

	fileURI, err := pathToFileURI(javaFile)
	if err != nil {
		return nil, fmt.Errorf("callHierarchy uri %s: %w", javaFile, err)
	}
	rawPrepare, err := client.Request(ctx, "textDocument/prepareCallHierarchy", map[string]any{
		"textDocument": map[string]any{"uri": fileURI},
		"position": map[string]int{
			"line":      maxInt(line, 0),
			"character": maxInt(col, 0),
		},
	})
	if err != nil {
		return nil, fmt.Errorf("prepareCallHierarchy: %w", err)
	}

	var items []lspCallHierarchyItem
	if err := json.Unmarshal(rawPrepare, &items); err != nil {
		return nil, fmt.Errorf("decode prepareCallHierarchy: %w", err)
	}

	var edges []*irv1.Edge
	for i := range items {
		item := items[i]
		rawOutgoing, err := client.Request(ctx, "callHierarchy/outgoingCalls", map[string]any{"item": item})
		if err != nil {
			log.Printf("javajdt: outgoingCalls %s %s: %v", javaFile, method.Id, err)
			continue
		}
		var calls []lspOutgoingCall
		if err := json.Unmarshal(rawOutgoing, &calls); err != nil {
			log.Printf("javajdt: decode outgoingCalls %s %s: %v", javaFile, method.Id, err)
			continue
		}
		for i := range calls {
			call := calls[i]
			targetID := callTargetID(call.To)
			if targetID == "" {
				continue
			}
			edges = append(edges, &irv1.Edge{
				SourceId: method.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_CALLS,
				Properties: map[string]string{
					"provenance":  "static",
					"is_external": strconv.FormatBool(isExternalURI(call.To.URI, javaFile)),
				},
			})
		}
	}
	return edges, nil
}

func callTargetID(item lspCallHierarchyItem) string {
	name := strings.TrimSpace(item.Name)
	if name == "" {
		return ""
	}
	className := callTargetClass(item)
	if className == "" {
		className = name
	}
	return fmt.Sprintf("method:class:%s.%s", className, name)
}

func callTargetClass(item lspCallHierarchyItem) string {
	detail := strings.TrimSpace(item.Detail)
	if detail != "" {
		beforeParams := detail
		if idx := strings.Index(beforeParams, "("); idx > 0 {
			beforeParams = beforeParams[:idx]
		}
		beforeParams = strings.TrimSpace(beforeParams)
		if strings.HasSuffix(beforeParams, "."+item.Name) {
			if idx := strings.LastIndex(beforeParams, "."); idx > 0 {
				return beforeParams[:idx]
			}
		}
		if strings.Contains(beforeParams, ".") && !strings.Contains(beforeParams, " ") {
			return beforeParams
		}
		if idx := strings.Index(beforeParams, "."); idx > 0 {
			return strings.TrimSpace(beforeParams[:idx])
		}
	}

	if item.URI != "" {
		parsed, err := url.Parse(item.URI)
		if err == nil && parsed.Path != "" {
			base := filepath.Base(parsed.Path)
			ext := filepath.Ext(base)
			if base != "" && ext != "" {
				return strings.TrimSuffix(base, ext)
			}
		}
	}
	return ""
}

func isExternalURI(callee, current string) bool {
	parsed, err := url.Parse(callee)
	if err != nil || parsed.Scheme != "file" {
		return true
	}
	calleePath, err := filepath.Abs(filepath.FromSlash(parsed.Path))
	if err != nil {
		return true
	}
	currentPath, err := filepath.Abs(current)
	if err != nil {
		return true
	}
	return calleePath != currentPath
}
