package rustanalyzer

import (
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
	reRustGenericArgs = regexp.MustCompile(`<([^>]+)>`)
	reRustWhereClause = regexp.MustCompile(`(?s)\bwhere\s+(.+?)(?:\{|;|$)`)
	reRustAsExpr      = regexp.MustCompile(`\b(\w+)\s+as\s+([\w:]+(?:<[^>]+>)?)`)
	reRustIntoCall    = regexp.MustCompile(`\.into\(\)`)
	reRustFromCall    = regexp.MustCompile(`([\w:]+)::from\s*\(`)
)

func parseGenericBounds(contents []byte, nodes []*irv1.Node) []*irv1.Edge {
	if len(contents) == 0 {
		return nil
	}
	typeParams := indexRustTypeParams(nodes)
	var edges []*irv1.Edge
	source := string(contents)

	for _, match := range reRustGenericArgs.FindAllStringSubmatch(source, -1) {
		if len(match) < 2 {
			continue
		}
		edges = append(edges, rustGenericBoundsFromClause(match[1], nodes, typeParams)...)
	}
	for _, match := range reRustWhereClause.FindAllStringSubmatch(source, -1) {
		if len(match) < 2 {
			continue
		}
		edges = append(edges, rustGenericBoundsFromClause(match[1], nodes, typeParams)...)
	}
	return dedupeRustHeuristicEdges(edges)
}

func parseTypeAssertions(contents []byte, file *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
	if len(contents) == 0 || file == nil {
		return nil
	}
	typeParams := indexRustTypeParams(nodes)
	lines := strings.Split(string(contents), "\n")
	var edges []*irv1.Edge
	for lineIdx, line := range lines {
		for _, match := range reRustAsExpr.FindAllStringSubmatch(line, -1) {
			if len(match) < 3 {
				continue
			}
			rawType := match[2]
			targetID, isExternal := resolveRustTypeID(file, rawType, nodes, typeParams)
			if targetID == "" {
				continue
			}
			edges = append(edges, &irv1.Edge{
				SourceId: file.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS,
				Properties: map[string]string{
					"provenance":  "heuristic_rust_as_regex",
					"line":        strconv.Itoa(lineIdx + 1),
					"is_external": boolString(isExternal),
				},
			})
		}
	}
	return dedupeRustHeuristicEdges(edges)
}

func parseConversions(contents []byte, file *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
	if len(contents) == 0 || file == nil {
		return nil
	}
	typeParams := indexRustTypeParams(nodes)
	lines := strings.Split(string(contents), "\n")
	var edges []*irv1.Edge
	for lineIdx, line := range lines {
		for range reRustIntoCall.FindAllStringIndex(line, -1) {
			edges = append(edges, &irv1.Edge{
				SourceId: file.Id,
				TargetId: "convert:into",
				Type:     irv1.EdgeType_EDGE_TYPE_CONVERTS_TO,
				Properties: map[string]string{
					"provenance":  "heuristic_rust_into_regex",
					"line":        strconv.Itoa(lineIdx + 1),
					"is_external": "true",
				},
			})
		}
		for _, match := range reRustFromCall.FindAllStringSubmatch(line, -1) {
			if len(match) < 2 {
				continue
			}
			rawType := match[1]
			targetID, isExternal := resolveRustTypeID(file, rawType, nodes, typeParams)
			if targetID == "" {
				continue
			}
			edges = append(edges, &irv1.Edge{
				SourceId: file.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONVERTS_TO,
				Properties: map[string]string{
					"provenance":  "heuristic_rust_from_regex",
					"line":        strconv.Itoa(lineIdx + 1),
					"is_external": boolString(isExternal),
				},
			})
		}
	}
	return dedupeRustHeuristicEdges(edges)
}

func rustGenericBoundsFromClause(clause string, nodes []*irv1.Node, typeParams map[string]*irv1.Node) []*irv1.Edge {
	var edges []*irv1.Edge
	for _, part := range splitRustTopLevel(clause, ',') {
		idx := topLevelRustColon(part)
		if idx < 0 {
			continue
		}
		typeParamName := strings.TrimSpace(part[:idx])
		if strings.HasPrefix(typeParamName, "'") {
			continue
		}
		typeParamName = strings.TrimPrefix(typeParamName, "for")
		typeParamName = strings.TrimSpace(typeParamName)
		typeParam := typeParams[typeParamName]
		if typeParam == nil {
			continue
		}
		for _, bound := range splitRustTopLevel(part[idx+1:], '+') {
			bound = strings.TrimSpace(bound)
			if bound == "" || strings.HasPrefix(bound, "'") || bound == "?Sized" {
				continue
			}
			targetID, found := resolveRustNodeID(bound, nil, nodes, irv1.NodeType_NODE_TYPE_INTERFACE)
			if targetID == "" {
				targetID = "class:" + baseRustTypeName(bound)
			}
			if targetID == "class:" {
				continue
			}
			edges = append(edges, &irv1.Edge{
				SourceId: typeParam.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_CONSTRAINS,
				Properties: map[string]string{
					"provenance":  "heuristic_rust_generic_bound_regex",
					"is_external": boolString(!found),
				},
			})
		}
	}
	return edges
}

func splitRustTopLevel(s string, sep rune) []string {
	var out []string
	depthAngle := 0
	depthParen := 0
	start := 0
	for i, r := range s {
		switch r {
		case '<':
			depthAngle++
		case '>':
			if depthAngle > 0 {
				depthAngle--
			}
		case '(':
			depthParen++
		case ')':
			if depthParen > 0 {
				depthParen--
			}
		default:
			if r == sep && depthAngle == 0 && depthParen == 0 {
				if item := strings.TrimSpace(s[start:i]); item != "" {
					out = append(out, item)
				}
				start = i + len(string(r))
			}
		}
	}
	if start < len(s) {
		if item := strings.TrimSpace(s[start:]); item != "" {
			out = append(out, item)
		}
	}
	return out
}

func dedupeRustHeuristicEdges(edges []*irv1.Edge) []*irv1.Edge {
	type signature struct {
		sourceID   string
		targetID   string
		edgeType   irv1.EdgeType
		provenance string
		line       string
	}
	seen := map[signature]struct{}{}
	out := make([]*irv1.Edge, 0, len(edges))
	for _, edge := range edges {
		if edge == nil {
			continue
		}
		sig := signature{
			sourceID:   edge.SourceId,
			targetID:   edge.TargetId,
			edgeType:   edge.Type,
			provenance: edge.Properties["provenance"],
			line:       edge.Properties["line"],
		}
		if _, ok := seen[sig]; ok {
			continue
		}
		seen[sig] = struct{}{}
		out = append(out, edge)
	}
	return out
}
