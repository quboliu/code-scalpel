package javajdt

import (
	"os"
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var javaImportRE = regexp.MustCompile(`(?m)^\s*import\s+(static\s+)?([a-zA-Z_$][\w.$]*(?:\.\*)?)\s*;`)

// parseImports scans Java import declarations and emits IMPORTS edges.
func parseImports(javaFile, fileID string) ([]*irv1.Edge, error) {
	contents, err := os.ReadFile(javaFile)
	if err != nil {
		return nil, err
	}

	matches := javaImportRE.FindAllStringSubmatch(string(contents), -1)
	edges := make([]*irv1.Edge, 0, len(matches))
	for _, match := range matches {
		target := match[2]
		targetID := "class:" + target
		targetKind := "class"
		if strings.HasSuffix(target, ".*") {
			targetID = "pkg:" + strings.TrimSuffix(target, ".*")
			targetKind = "package"
		}

		edges = append(edges, &irv1.Edge{
			SourceId: fileID,
			TargetId: targetID,
			Type:     irv1.EdgeType_EDGE_TYPE_IMPORTS,
			Properties: map[string]string{
				"provenance":  "static",
				"is_static":   strconv.FormatBool(match[1] != ""),
				"target_kind": targetKind,
				"is_external": "true",
			},
		})
	}

	return edges, nil
}
