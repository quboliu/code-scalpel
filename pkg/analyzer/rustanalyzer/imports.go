package rustanalyzer

import (
	"regexp"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var reRustUseStmt = regexp.MustCompile(`(?m)^\s*(?:pub\s+)?use\s+([\w:]+(?:::\{[^}]+\}|::\*)?)\s*;`)

func parseImports(contents []byte, fileNode *irv1.Node) []*irv1.Edge {
	if fileNode == nil {
		return nil
	}

	matches := reRustUseStmt.FindAllSubmatch(contents, -1)
	edges := make([]*irv1.Edge, 0, len(matches))
	for _, match := range matches {
		path := strings.TrimSpace(string(match[1]))
		edges = append(edges, &irv1.Edge{
			SourceId: fileNode.Id,
			TargetId: "use:" + path,
			Type:     irv1.EdgeType_EDGE_TYPE_IMPORTS,
			Properties: map[string]string{
				"provenance":  "heuristic_rust_use_regex",
				"is_external": boolString(isExternalRustUse(path)),
			},
		})
	}
	return edges
}

func isExternalRustUse(path string) bool {
	return !strings.HasPrefix(path, "crate::") &&
		!strings.HasPrefix(path, "self::") &&
		!strings.HasPrefix(path, "super::")
}
