package rustanalyzer

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"
	"sync"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

type rustLSPCallHierarchyItem struct {
	Name           string          `json:"name"`
	Kind           int             `json:"kind"`
	Detail         string          `json:"detail,omitempty"`
	URI            string          `json:"uri"`
	Range          lspRange        `json:"range"`
	SelectionRange lspRange        `json:"selectionRange"`
	Data           json.RawMessage `json:"data,omitempty"`
}

type rustLSPOutgoingCall struct {
	To         rustLSPCallHierarchyItem `json:"to"`
	FromRanges []lspRange               `json:"fromRanges"`
}

var rustCallHierarchyIndex = struct {
	sync.RWMutex
	byPosition map[string]string
}{
	byPosition: map[string]string{},
}

func indexRustCallHierarchyTargets(nodes []*irv1.Node) {
	rustCallHierarchyIndex.Lock()
	defer rustCallHierarchyIndex.Unlock()
	for _, node := range nodes {
		if node == nil ||
			(node.Type != irv1.NodeType_NODE_TYPE_METHOD && node.Type != irv1.NodeType_NODE_TYPE_FUNCTION) {
			continue
		}
		filePath := node.Properties["file_path"]
		if filePath == "" {
			continue
		}
		lineStart, errLine := strconv.Atoi(node.Properties["line_start"])
		charStart, errChar := strconv.Atoi(node.Properties["column_start"])
		if errLine != nil || errChar != nil {
			continue
		}
		fileURI, err := pathToFileURI(filePath)
		if err != nil {
			continue
		}
		rustCallHierarchyIndex.byPosition[rustCallTargetKey(fileURI, lineStart-1, charStart-1)] = node.Id
	}
}

func fetchRustOutgoingCalls(ctx context.Context, client *lsp.Client, rustFile string, fn *irv1.Node, line, col int) ([]*irv1.Edge, error) {
	if client == nil || fn == nil {
		return nil, nil
	}

	fileURI, err := pathToFileURI(rustFile)
	if err != nil {
		return nil, fmt.Errorf("callHierarchy uri %s: %w", rustFile, err)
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

	var items []rustLSPCallHierarchyItem
	if err := json.Unmarshal(rawPrepare, &items); err != nil {
		return nil, fmt.Errorf("decode prepareCallHierarchy: %w", err)
	}
	if len(items) == 0 {
		return nil, nil
	}

	var edges []*irv1.Edge
	for i := range items {
		item := items[i]
		rawOutgoing, err := client.Request(ctx, "callHierarchy/outgoingCalls", map[string]any{"item": item})
		if err != nil {
			log.Printf("rustanalyzer: outgoingCalls %s %s: %v", rustFile, fn.Id, err)
			continue
		}
		var calls []rustLSPOutgoingCall
		if err := json.Unmarshal(rawOutgoing, &calls); err != nil {
			log.Printf("rustanalyzer: decode outgoingCalls %s %s: %v", rustFile, fn.Id, err)
			continue
		}
		for i := range calls {
			call := calls[i]
			targetID, isExternal := rustCallTargetID(call.To)
			if targetID == "" {
				continue
			}
			edges = append(edges, &irv1.Edge{
				SourceId: fn.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_CALLS,
				Properties: map[string]string{
					"provenance":  "static",
					"is_external": boolString(isExternal),
				},
			})
		}
	}
	return edges, nil
}

func rustCallTargetID(item rustLSPCallHierarchyItem) (string, bool) {
	if strings.TrimSpace(item.Name) == "" {
		return "", false
	}
	for _, pos := range []lspPos{item.SelectionRange.Start, item.Range.Start} {
		if targetID := indexedRustCallTargetID(item.URI, pos.Line, pos.Character); targetID != "" {
			return targetID, false
		}
	}
	return "extern_fn:" + strings.TrimSpace(item.Name), true
}

func indexedRustCallTargetID(fileURI string, line, col int) string {
	rustCallHierarchyIndex.RLock()
	defer rustCallHierarchyIndex.RUnlock()
	return rustCallHierarchyIndex.byPosition[rustCallTargetKey(fileURI, line, col)]
}

func rustCallTargetKey(fileURI string, line, col int) string {
	parsed, err := url.Parse(fileURI)
	if err == nil && parsed.Scheme == "file" {
		if abs, absErr := filepath.Abs(filepath.FromSlash(parsed.Path)); absErr == nil {
			fileURI = (&url.URL{Scheme: "file", Path: filepath.ToSlash(abs)}).String()
		}
	}
	return fmt.Sprintf("%s:%d:%d", fileURI, line, col)
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
