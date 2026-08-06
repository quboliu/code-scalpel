package javajdt

import (
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
	reGenericBounds = regexp.MustCompile(`<\s*(\w+)\s+extends\s+([\w.<>\[\],&\s]+?)\s*>`)
	reCastExpr      = regexp.MustCompile(`\(\s*([A-Z][\w.<>\[\]]*)\s*\)\s*[\w(]`)
)

// parseGenericBounds emits heuristic CONSTRAINS edges from generic detail strings.
func parseGenericBounds(nodes []*irv1.Node) []*irv1.Edge {
	typeParams := indexTypeParams(nodes)
	var edges []*irv1.Edge
	for _, host := range nodes {
		if host.Type != irv1.NodeType_NODE_TYPE_CLASS &&
			host.Type != irv1.NodeType_NODE_TYPE_INTERFACE &&
			host.Type != irv1.NodeType_NODE_TYPE_METHOD {
			continue
		}
		detail := host.Properties["detail"]
		if detail == "" {
			continue
		}
		for _, m := range reGenericBounds.FindAllStringSubmatch(detail, -1) {
			if len(m) < 3 {
				continue
			}
			typeParam := typeParams[host.Id+"::"+m[1]]
			if typeParam == nil {
				continue
			}
			for _, bound := range strings.Split(m[2], "&") {
				bound = strings.TrimSpace(bound)
				targetID := canonicalTypeID(bound)
				if targetID == "" {
					continue
				}
				edges = append(edges, &irv1.Edge{
					SourceId: typeParam.Id,
					TargetId: targetID,
					Type:     irv1.EdgeType_EDGE_TYPE_CONSTRAINS,
					Properties: map[string]string{
						"provenance":  "heuristic_java_generic_bound",
						"is_external": strconv.FormatBool(isExternal(bound)),
					},
				})
			}
		}
	}
	return edges
}

// parseCastExprs emits heuristic TYPE_ASSERTS and CONVERTS_TO edges for Java casts.
func parseCastExprs(source []byte, _ *irv1.Node, methodNodes []*irv1.Node) []*irv1.Edge {
	var edges []*irv1.Edge
	lines := strings.Split(string(source), "\n")
	for lineIdx, line := range lines {
		for _, m := range reCastExpr.FindAllStringSubmatch(line, -1) {
			if len(m) < 2 {
				continue
			}
			rawType := m[1]
			targetID := canonicalTypeID(rawType)
			if targetID == "" {
				continue
			}
			host := enclosingMethod(methodNodes, lineIdx+1)
			if host == nil {
				continue
			}
			for _, edgeType := range []irv1.EdgeType{
				irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS,
				irv1.EdgeType_EDGE_TYPE_CONVERTS_TO,
			} {
				edges = append(edges, &irv1.Edge{
					SourceId: host.Id,
					TargetId: targetID,
					Type:     edgeType,
					Properties: map[string]string{
						"provenance":  "heuristic_java_cast_regex",
						"line":        strconv.Itoa(lineIdx + 1),
						"is_external": strconv.FormatBool(isExternal(rawType)),
					},
				})
			}
		}
	}
	return edges
}

func enclosingMethod(methods []*irv1.Node, line int) *irv1.Node {
	for _, method := range methods {
		if method.Type != irv1.NodeType_NODE_TYPE_METHOD {
			continue
		}
		start, _ := strconv.Atoi(method.Properties["line_start"])
		end, _ := strconv.Atoi(method.Properties["line_end"])
		if line >= start && line <= end {
			return method
		}
	}
	return nil
}
