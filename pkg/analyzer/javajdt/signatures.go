package javajdt

import (
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
	reMethodParams     = regexp.MustCompile(`^\(([^)]*)\)`)
	reMethodNameParams = regexp.MustCompile(`\(([^)]*)\)`)
	reMethodReturn     = regexp.MustCompile(`\)\s*:\s*([\w.\[\]<>,?\s]+?)(?:\s+throws\b|$)`)
	reMethodThrows     = regexp.MustCompile(`throws\s+(.+)$`)
	reFieldType        = regexp.MustCompile(`^\s*:\s*([\w.\[\]<>,?\s]+)$`)
)

// parseMethodSignatures emits ACCEPTS, RETURNS and PANICS_WITH edges from JDT method
// detail strings. When detail is empty (jdt.ls 1.41.0 isolated-file mode often returns
// empty detail), it falls back to parsing the method `name` field which jdt.ls embeds
// the parameter list into, e.g. "save(T)" or "main(String[])".
func parseMethodSignatures(nodes []*irv1.Node) []*irv1.Edge {
	typeParams := indexTypeParams(nodes)
	var edges []*irv1.Edge
	for _, n := range nodes {
		if n.Type != irv1.NodeType_NODE_TYPE_METHOD {
			continue
		}
		detail := n.Properties["detail"]
		if detail != "" {
			edges = append(edges, accepts(n, detail, typeParams)...)
			if e := returns(n, detail, typeParams); e != nil {
				edges = append(edges, e)
			}
			edges = append(edges, panicsWith(n, detail)...)
			continue
		}
		// fallback: jdt.ls name like "save(T)" / "main(String[])" / "UserService(Logger)"
		edges = append(edges, acceptsFromName(n, typeParams)...)
	}
	return edges
}

// acceptsFromName extracts ACCEPTS edges from a method node when detail is empty.
// jdt.ls 1.41.0 embeds parameter types into the symbol name, like "save(T)" or
// "main(String[])". We extract the `(...)` portion and reuse splitParamTypes.
func acceptsFromName(method *irv1.Node, typeParams map[string]*irv1.Node) []*irv1.Edge {
	m := reMethodNameParams.FindStringSubmatch(method.Name)
	if len(m) < 2 || strings.TrimSpace(m[1]) == "" {
		return nil
	}
	paramTypes := splitParamTypes(m[1])
	edges := make([]*irv1.Edge, 0, len(paramTypes))
	for i, rawType := range paramTypes {
		targetID := resolveTypeID(method, rawType, typeParams)
		if targetID == "" {
			continue
		}
		e := &irv1.Edge{
			SourceId: method.Id,
			TargetId: targetID,
			Type:     irv1.EdgeType_EDGE_TYPE_ACCEPTS,
			Properties: map[string]string{
				"provenance":  "static",
				"param_index": strconv.Itoa(i),
				"source":      "jdt_method_name_fallback",
			},
		}
		if isExternal(rawType) {
			e.Properties["is_external"] = "true"
		}
		edges = append(edges, e)
	}
	return edges
}

// parseFieldSignatures emits FIELD_OF_TYPE edges from JDT field detail strings.
func parseFieldSignatures(nodes []*irv1.Node) []*irv1.Edge {
	typeParams := indexTypeParams(nodes)
	var edges []*irv1.Edge
	for _, n := range nodes {
		if n.Type != irv1.NodeType_NODE_TYPE_FIELD {
			continue
		}
		if e := fieldOfType(n, typeParams); e != nil {
			edges = append(edges, e)
		}
	}
	return edges
}

func accepts(method *irv1.Node, detail string, typeParams map[string]*irv1.Node) []*irv1.Edge {
	m := reMethodParams.FindStringSubmatch(detail)
	if len(m) < 2 || strings.TrimSpace(m[1]) == "" {
		return nil
	}

	paramTypes := splitParamTypes(m[1])
	edges := make([]*irv1.Edge, 0, len(paramTypes))
	for i, rawType := range paramTypes {
		targetID := resolveTypeID(method, rawType, typeParams)
		if targetID == "" {
			continue
		}
		e := &irv1.Edge{
			SourceId: method.Id,
			TargetId: targetID,
			Type:     irv1.EdgeType_EDGE_TYPE_ACCEPTS,
			Properties: map[string]string{
				"provenance":  "static",
				"param_index": strconv.Itoa(i),
			},
		}
		if isExternal(rawType) {
			e.Properties["is_external"] = "true"
		}
		edges = append(edges, e)
	}
	return edges
}

func returns(method *irv1.Node, detail string, typeParams map[string]*irv1.Node) *irv1.Edge {
	m := reMethodReturn.FindStringSubmatch(detail)
	if len(m) < 2 {
		return nil
	}
	rawType := strings.TrimSpace(m[1])
	if rawType == "" || rawType == "void" {
		return nil
	}
	targetID := resolveTypeID(method, rawType, typeParams)
	if targetID == "" {
		return nil
	}
	return &irv1.Edge{
		SourceId: method.Id,
		TargetId: targetID,
		Type:     irv1.EdgeType_EDGE_TYPE_RETURNS,
		Properties: map[string]string{
			"provenance":  "static",
			"is_external": strconv.FormatBool(isExternal(rawType)),
		},
	}
}

func panicsWith(method *irv1.Node, detail string) []*irv1.Edge {
	m := reMethodThrows.FindStringSubmatch(detail)
	if len(m) < 2 {
		return nil
	}

	excTypes := strings.Split(m[1], ",")
	edges := make([]*irv1.Edge, 0, len(excTypes))
	for _, rawType := range excTypes {
		rawType = strings.TrimSpace(rawType)
		if rawType == "" {
			continue
		}
		targetID := canonicalTypeID(rawType)
		if targetID == "" {
			continue
		}
		edges = append(edges, &irv1.Edge{
			SourceId: method.Id,
			TargetId: targetID,
			Type:     irv1.EdgeType_EDGE_TYPE_PANICS_WITH,
			Properties: map[string]string{
				"provenance":  "static",
				"is_external": strconv.FormatBool(isExternal(rawType)),
			},
		})
	}
	return edges
}

func fieldOfType(field *irv1.Node, typeParams map[string]*irv1.Node) *irv1.Edge {
	detail := field.Properties["detail"]
	m := reFieldType.FindStringSubmatch(detail)
	if len(m) < 2 {
		return nil
	}
	rawType := strings.TrimSpace(m[1])
	if rawType == "" {
		return nil
	}
	targetID := resolveTypeID(field, rawType, typeParams)
	if targetID == "" {
		return nil
	}
	return &irv1.Edge{
		SourceId: field.Id,
		TargetId: targetID,
		Type:     irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE,
		Properties: map[string]string{
			"provenance":  "static",
			"is_external": strconv.FormatBool(isExternal(rawType)),
		},
	}
}

func splitParamTypes(s string) []string {
	var out []string
	depth := 0
	start := 0
	for i, r := range s {
		switch r {
		case '<', '(':
			depth++
		case '>', ')':
			if depth > 0 {
				depth--
			}
		case ',':
			if depth == 0 {
				item := strings.TrimSpace(s[start:i])
				if item != "" {
					out = append(out, item)
				}
				start = i + 1
			}
		}
	}
	if start < len(s) {
		last := strings.TrimSpace(s[start:])
		if last != "" {
			out = append(out, last)
		}
	}
	for i, p := range out {
		out[i] = stripParamName(p)
	}
	return out
}

func stripParamName(s string) string {
	s = strings.TrimSpace(s)
	depth := 0
	for i := len(s) - 1; i >= 0; i-- {
		switch s[i] {
		case '>':
			depth++
		case '<':
			if depth > 0 {
				depth--
			}
		case ' ', '\t':
			if depth == 0 {
				return strings.TrimSpace(s[:i])
			}
		}
	}
	return s
}

func canonicalTypeID(t string) string {
	t = baseTypeName(t)
	if t == "" {
		return ""
	}
	if isPrimitive(t) {
		return "primitive:" + t
	}
	if pkg := stdShortPackage(t); pkg != "" {
		return "class:" + pkg + "." + t
	}
	if strings.Contains(t, ".") {
		return "class:" + t
	}
	return "class:" + t
}

func resolveTypeID(host *irv1.Node, rawType string, typeParams map[string]*irv1.Node) string {
	base := baseTypeName(rawType)
	if base == "" {
		return ""
	}
	for _, ownerID := range typeParamOwnerCandidates(host) {
		if tp := typeParams[ownerID+"::"+base]; tp != nil {
			return tp.Id
		}
	}
	return canonicalTypeID(base)
}

func indexTypeParams(nodes []*irv1.Node) map[string]*irv1.Node {
	index := map[string]*irv1.Node{}
	for _, n := range nodes {
		if n.Type != irv1.NodeType_NODE_TYPE_TYPE_PARAM {
			continue
		}
		parentID := n.Properties["parent_id"]
		if parentID == "" {
			continue
		}
		index[parentID+"::"+n.Name] = n
	}
	return index
}

func typeParamOwnerCandidates(host *irv1.Node) []string {
	if host == nil {
		return nil
	}
	seen := map[string]bool{}
	var out []string
	add := func(id string) {
		if id == "" || seen[id] {
			return
		}
		seen[id] = true
		out = append(out, id)
	}
	add(host.Id)
	parentID := host.Properties["parent_id"]
	add(parentID)
	for parentID != "" {
		parentID = trimEntityParent(parentID)
		add(parentID)
	}
	return out
}

func trimEntityParent(id string) string {
	if strings.HasPrefix(id, "method:") || strings.HasPrefix(id, "field:") || strings.HasPrefix(id, "var:") ||
		strings.HasPrefix(id, "param:") || strings.HasPrefix(id, "const:") || strings.HasPrefix(id, "typeparam:") {
		id = strings.TrimPrefix(id, "method:")
		id = strings.TrimPrefix(id, "field:")
		id = strings.TrimPrefix(id, "var:")
		id = strings.TrimPrefix(id, "param:")
		id = strings.TrimPrefix(id, "const:")
		id = strings.TrimPrefix(id, "typeparam:")
		if idx := strings.LastIndex(id, "."); idx > 0 {
			return id[:idx]
		}
	}
	return ""
}

func baseTypeName(t string) string {
	t = strings.TrimSpace(t)
	t = strings.TrimPrefix(t, "? extends ")
	t = strings.TrimPrefix(t, "? super ")
	t = strings.TrimPrefix(t, "?")
	t = strings.TrimSpace(t)
	if idx := strings.Index(t, "<"); idx > 0 {
		t = t[:idx]
	}
	t = strings.TrimSuffix(t, "...")
	for strings.HasSuffix(t, "[]") {
		t = strings.TrimSuffix(t, "[]")
	}
	return strings.TrimSpace(t)
}

func isExternal(t string) bool {
	t = baseTypeName(t)
	return isPrimitive(t) || stdShortPackage(t) != "" || strings.HasPrefix(t, "java.")
}

func isPrimitive(t string) bool {
	switch t {
	case "void", "boolean", "byte", "char", "short", "int", "long", "float", "double":
		return true
	default:
		return false
	}
}

func knownStdShort(t string) bool {
	return stdShortPackage(t) != ""
}

func stdShortPackage(t string) string {
	switch t {
	case "String", "Object", "Integer", "Long", "Boolean", "Byte", "Short", "Float", "Double",
		"Character", "Number", "Throwable", "Exception", "RuntimeException", "Error",
		"Class", "System", "Thread", "Runnable", "Comparable":
		return "java.lang"
	case "List", "Map", "Set", "Collection", "Optional", "Iterator", "Iterable":
		return "java.util"
	default:
		return ""
	}
}
