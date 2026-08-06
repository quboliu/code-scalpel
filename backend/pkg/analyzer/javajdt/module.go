package javajdt

import (
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var reModuleDecl = regexp.MustCompile(`(?m)^\s*(?:open\s+)?module\s+([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*\{`)

func moduleNodeFromSymbol(s lspDocumentSymbol, javaFile string) *irv1.Node {
	name := strings.TrimSpace(s.Name)
	if name == "" {
		return nil
	}
	props := map[string]string{
		"file_path":    javaFile,
		"line_start":   intString(s.Range.Start.Line + 1),
		"line_end":     intString(s.Range.End.Line + 1),
		"column_start": intString(s.Range.Start.Character + 1),
		"column_end":   intString(s.Range.End.Character + 1),
		"provenance":   "static",
	}
	if s.Detail != "" {
		props["detail"] = s.Detail
	}
	return &irv1.Node{
		Id:            "module:" + name,
		Type:          irv1.NodeType_NODE_TYPE_MODULE,
		Name:          name,
		QualifiedName: name,
		Location:      locationForSymbol(javaFile, s),
		Properties:    props,
	}
}

func moduleNodeFromSource(source []byte, javaFile, rootDir string) *irv1.Node {
	match := reModuleDecl.FindSubmatchIndex(source)
	if len(match) < 4 {
		return nil
	}
	name := strings.TrimSpace(string(source[match[2]:match[3]]))
	if name == "" {
		return nil
	}
	line := 1 + strings.Count(string(source[:match[0]]), "\n")
	relPath := relativePath(rootDir, javaFile)
	return &irv1.Node{
		Id:            "module:" + name,
		Type:          irv1.NodeType_NODE_TYPE_MODULE,
		Name:          name,
		QualifiedName: name,
		Location: &irv1.Location{
			FilePath:  relPath,
			StartLine: int32(line),
		},
		Properties: map[string]string{
			"file_path":  javaFile,
			"line_start": intString(line),
			"line_end":   intString(line),
			"provenance": "static",
		},
	}
}

func hasModuleNode(nodes []*irv1.Node) bool {
	for _, node := range nodes {
		if node != nil && node.Type == irv1.NodeType_NODE_TYPE_MODULE {
			return true
		}
	}
	return false
}

func intString(v int) string {
	return strconv.Itoa(v)
}
