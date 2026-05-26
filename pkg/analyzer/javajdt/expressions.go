package javajdt

import (
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
	reInstantiation = regexp.MustCompile(`\bnew\s+([A-Z][\w.]*)(?:\s*<[^>]*>)?\s*\(`)
	reLaunchThread  = regexp.MustCompile(`\bnew\s+(?:[A-Za-z_][\w]*\.)?Thread\b.*\.start\s*\(`)
	reLaunchExec    = regexp.MustCompile(`\b([A-Za-z_][\w]*)\.(?:submit|execute)\s*\(`)
	reAssign        = regexp.MustCompile(`\b([A-Za-z_][\w]*)\s*(?:\+=|-=|\*=|/=|%=|<<=|>>=|>>>=|&=|\|=|\^=|=)`)
	reIncDec        = regexp.MustCompile(`(\+\+|\-\-)\s*([A-Za-z_][\w]*)|([A-Za-z_][\w]*)\s*(\+\+|\-\-)`)
	reMutatingCall  = regexp.MustCompile(`\b([A-Za-z_][\w]*)\s*\.\s*(?:append|put|set|add)\s*\(`)
	reIdentifier    = regexp.MustCompile(`[A-Za-z_][\w]*`)
	reTypeRef       = regexp.MustCompile(`\b([A-Z][\w.]*[A-Za-z_]\w*)\b`)
)

var javaLangTypeFallback = map[string]string{
	"ExecutorService":  "class:java.util.concurrent.ExecutorService",
	"StringBuilder":    "class:java.lang.StringBuilder",
	"Runnable":         "class:java.lang.Runnable",
	"Thread":           "class:java.lang.Thread",
	"RuntimeException": "class:java.lang.RuntimeException",
	"Throwable":        "class:java.lang.Throwable",
	"Exception":        "class:java.lang.Exception",
	"System":           "class:java.lang.System",
	"Object":           "class:java.lang.Object",
}

type expressionEdgeSignature struct {
	sourceID   string
	targetID   string
	edgeType   irv1.EdgeType
	provenance string
}

type readWriteResult struct {
	reads  []*irv1.Edge
	writes []*irv1.Edge
}

func parseExpressionEdges(contents []byte, _ *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
	if len(contents) == 0 {
		return nil
	}

	methods := methodsFromNodes(nodes)
	typeIndex := indexTypeIDs(nodes)
	methodLocals, typeFields := indexExpressionLocals(nodes)

	var edges []*irv1.Edge
	edges = append(edges, parseInstantiates(contents, methods, typeIndex)...)
	edges = append(edges, parseLaunches(contents, methods)...)

	rw := parseReadsAndWrites(contents, methods, methodLocals, typeFields)
	edges = append(edges, rw.reads...)
	edges = append(edges, rw.writes...)

	edges = append(edges, parseReferences(contents, methods, typeIndex)...)
	return dedupeExpressionEdges(edges)
}

func parseInstantiates(contents []byte, methods []*irv1.Node, typeIndex map[string]string) []*irv1.Edge {
	lines := strings.Split(string(contents), "\n")
	edges := make([]*irv1.Edge, 0)

	for lineNumber, line := range lines {
		method := enclosingMethod(methods, lineNumber+1)
		if method == nil {
			continue
		}
		for _, match := range reInstantiation.FindAllStringSubmatch(line, -1) {
			if len(match) < 2 {
				continue
			}
			targetID, isExternal := resolveExpressionTypeID(match[1], typeIndex)
			if targetID == "" {
				continue
			}

			edges = append(edges, &irv1.Edge{
				SourceId: method.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_INSTANTIATES,
				Properties: map[string]string{
					"provenance":  "heuristic_java_new_expr",
					"line":        strconv.Itoa(lineNumber + 1),
					"is_external": strconv.FormatBool(isExternal),
				},
			})
		}
	}
	return edges
}

func parseLaunches(contents []byte, methods []*irv1.Node) []*irv1.Edge {
	lines := strings.Split(string(contents), "\n")
	edges := make([]*irv1.Edge, 0)

	for lineNumber, line := range lines {
		method := enclosingMethod(methods, lineNumber+1)
		if method == nil {
			continue
		}
		if reLaunchThread.MatchString(line) {
			edges = append(edges, &irv1.Edge{
				SourceId: method.Id,
				TargetId: "class:java.lang.Thread",
				Type:     irv1.EdgeType_EDGE_TYPE_LAUNCHES,
				Properties: map[string]string{
					"provenance":  "heuristic_java_thread_launch",
					"line":        strconv.Itoa(lineNumber + 1),
					"is_external": "true",
				},
			})
		}
		if reLaunchExec.MatchString(line) {
			edges = append(edges, &irv1.Edge{
				SourceId: method.Id,
				TargetId: "class:java.util.concurrent.ExecutorService",
				Type:     irv1.EdgeType_EDGE_TYPE_LAUNCHES,
				Properties: map[string]string{
					"provenance":  "heuristic_java_thread_launch",
					"line":        strconv.Itoa(lineNumber + 1),
					"is_external": "true",
				},
			})
		}
	}
	return edges
}

func parseReferences(contents []byte, methods []*irv1.Node, typeIndex map[string]string) []*irv1.Edge {
	lines := strings.Split(string(contents), "\n")
	edges := make([]*irv1.Edge, 0)
	seen := make(map[expressionEdgeSignature]struct{})

	for lineNumber, line := range lines {
		method := enclosingMethod(methods, lineNumber+1)
		if method == nil {
			continue
		}
		for _, match := range reTypeRef.FindAllStringSubmatch(line, -1) {
			if len(match) < 2 {
				continue
			}
			targetID, isExternal := resolveExpressionTypeID(match[1], typeIndex)
			if targetID == "" {
				continue
			}
			sig := expressionEdgeSignature{
				sourceID:   method.Id,
				targetID:   targetID,
				edgeType:   irv1.EdgeType_EDGE_TYPE_REFERENCES,
				provenance: "heuristic_java_type_ref_fallback",
			}
			if _, ok := seen[sig]; ok {
				continue
			}
			seen[sig] = struct{}{}
			edges = append(edges, &irv1.Edge{
				SourceId: method.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_REFERENCES,
				Properties: map[string]string{
					"provenance":  "heuristic_java_type_ref_fallback",
					"line":        strconv.Itoa(lineNumber + 1),
					"is_external": strconv.FormatBool(isExternal),
				},
			})
		}
	}
	return edges
}

func parseReadsAndWrites(contents []byte, methods []*irv1.Node, methodLocals, typeFields map[string]map[string]string) readWriteResult {
	lines := strings.Split(string(contents), "\n")
	result := readWriteResult{}

	for lineNumber, line := range lines {
		method := enclosingMethod(methods, lineNumber+1)
		if method == nil {
			continue
		}

		writeIDsByName := parseWriteTargets(line, method, methodLocals, typeFields)
		for name, targetID := range writeIDsByName {
			result.writes = append(result.writes, &irv1.Edge{
				SourceId: method.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_WRITES,
				Properties: map[string]string{
					"provenance":  "heuristic_java_data_flow_regex",
					"line":        strconv.Itoa(lineNumber + 1),
					"is_external": "false",
					"target_name": name,
				},
			})
		}

		for _, name := range parseIdentifiers(line) {
			if _, ok := writeIDsByName[name]; ok {
				continue
			}
			targetID := resolveValueNodeID(method, name, methodLocals, typeFields)
			if targetID == "" {
				continue
			}
			result.reads = append(result.reads, &irv1.Edge{
				SourceId: method.Id,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_READS,
				Properties: map[string]string{
					"provenance":  "heuristic_java_data_flow_regex",
					"line":        strconv.Itoa(lineNumber + 1),
					"is_external": "false",
				},
			})
		}
	}
	return result
}

func parseWriteTargets(line string, method *irv1.Node, methodLocals, typeFields map[string]map[string]string) map[string]string {
	targets := make(map[string]string)

	for _, match := range reAssign.FindAllStringSubmatch(line, -1) {
		if len(match) < 2 {
			continue
		}
		name := strings.TrimSpace(match[1])
		targetID := resolveValueNodeID(method, name, methodLocals, typeFields)
		if targetID == "" {
			continue
		}
		targets[name] = targetID
	}

	for _, match := range reIncDec.FindAllStringSubmatch(line, -1) {
		name := ""
		if len(match) >= 3 {
			name = strings.TrimSpace(match[2])
		}
		if name == "" && len(match) >= 4 {
			name = strings.TrimSpace(match[3])
		}
		if name == "" {
			continue
		}
		targetID := resolveValueNodeID(method, name, methodLocals, typeFields)
		if targetID == "" {
			continue
		}
		targets[name] = targetID
	}

	for _, match := range reMutatingCall.FindAllStringSubmatch(line, -1) {
		if len(match) < 2 {
			continue
		}
		name := strings.TrimSpace(match[1])
		targetID := resolveValueNodeID(method, name, methodLocals, typeFields)
		if targetID == "" {
			continue
		}
		targets[name] = targetID
	}
	return targets
}

func parseIdentifiers(line string) []string {
	idents := make([]string, 0)
	for _, ident := range reIdentifier.FindAllString(line, -1) {
		idents = append(idents, ident)
	}
	return idents
}

func resolveValueNodeID(method *irv1.Node, name string, methodLocals, typeFields map[string]map[string]string) string {
	if method == nil || name == "" {
		return ""
	}
	if locals, ok := methodLocals[method.Id]; ok {
		if id := locals[name]; id != "" {
			return id
		}
	}
	if ownerID := method.Properties["parent_id"]; ownerID != "" {
		if fields, ok := typeFields[ownerID]; ok {
			if id := fields[name]; id != "" {
				return id
			}
		}
	}
	return ""
}

func resolveExpressionTypeID(rawType string, typeIndex map[string]string) (string, bool) {
	typeName := baseTypeName(strings.TrimSpace(rawType))
	if typeName == "" {
		return "", false
	}

	if exact := typeIndex[typeName]; exact != "" {
		return exact, false
	}
	if exact := typeIndex["class:"+typeName]; exact != "" {
		return exact, false
	}
	if exact := typeIndex["iface:"+typeName]; exact != "" {
		return exact, false
	}
	if exact := typeIndex[strings.TrimPrefix(typeName, "class:")]; exact != "" {
		return exact, false
	}
	if fallback, ok := javaLangTypeFallback[typeName]; ok {
		return fallback, true
	}
	canonical := canonicalTypeID(typeName)
	if canonical == "" {
		return "", false
	}
	if strings.Contains(typeName, ".") {
		return canonical, true
	}
	if isExternal(typeName) {
		return canonical, true
	}
	return "", false
}

func methodsFromNodes(nodes []*irv1.Node) []*irv1.Node {
	methods := make([]*irv1.Node, 0)
	for _, node := range nodes {
		if node == nil {
			continue
		}
		if node.Type == irv1.NodeType_NODE_TYPE_METHOD {
			methods = append(methods, node)
		}
	}
	return methods
}

func indexTypeIDs(nodes []*irv1.Node) map[string]string {
	out := make(map[string]string, len(nodes))
	for _, node := range nodes {
		if node == nil {
			continue
		}
		switch node.Type {
		case irv1.NodeType_NODE_TYPE_CLASS, irv1.NodeType_NODE_TYPE_INTERFACE, irv1.NodeType_NODE_TYPE_ENUM:
			if node.Name != "" {
				out[node.Name] = node.Id
			}
			if node.QualifiedName != "" {
				out[node.QualifiedName] = node.Id
			}
			out["class:"+node.QualifiedName] = node.Id
			out["iface:"+node.QualifiedName] = node.Id
		}
	}
	return out
}

func indexExpressionLocals(nodes []*irv1.Node) (map[string]map[string]string, map[string]map[string]string) {
	methodLocals := make(map[string]map[string]string)
	typeFields := make(map[string]map[string]string)

	for _, node := range nodes {
		if node == nil || node.Properties == nil {
			continue
		}
		parentID := node.Properties["parent_id"]
		if parentID == "" {
			continue
		}

		switch node.Type {
		case irv1.NodeType_NODE_TYPE_PARAMETER, irv1.NodeType_NODE_TYPE_VARIABLE:
			if _, ok := methodLocals[parentID]; !ok {
				methodLocals[parentID] = make(map[string]string)
			}
			methodLocals[parentID][node.Name] = node.Id
		case irv1.NodeType_NODE_TYPE_FIELD:
			if _, ok := typeFields[parentID]; !ok {
				typeFields[parentID] = make(map[string]string)
			}
			typeFields[parentID][node.Name] = node.Id
		}
	}
	return methodLocals, typeFields
}

func dedupeExpressionEdges(in []*irv1.Edge) []*irv1.Edge {
	out := make([]*irv1.Edge, 0, len(in))
	seen := make(map[expressionEdgeSignature]struct{}, len(in))

	for _, edge := range in {
		if edge == nil {
			continue
		}
		sig := expressionEdgeSignature{
			sourceID:   edge.SourceId,
			targetID:   edge.TargetId,
			edgeType:   edge.Type,
			provenance: edge.Properties["provenance"],
		}
		if sig.sourceID == "" || sig.targetID == "" {
			continue
		}
		if _, ok := seen[sig]; ok {
			continue
		}
		seen[sig] = struct{}{}
		out = append(out, edge)
	}
	return out
}
