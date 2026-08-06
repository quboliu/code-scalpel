package rustanalyzer

import (
	"regexp"
	"strconv"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
	reRustFnParams  = regexp.MustCompile(`^(?:pub\s+)?(?:async\s+)?(?:unsafe\s+)?fn(?:\s+[A-Za-z_]\w*)?\s*(?:<[^>]+>)?\s*\(([^)]*)\)`)
	reRustFnReturn  = regexp.MustCompile(`\)\s*->\s*(.+?)(?:\s+where\b|\s*\{|$)`)
	reRustFieldType = regexp.MustCompile(`^\s*:?\s*(.+?)\s*$`)
)

func parseMethodSignatures(nodes []*irv1.Node) []*irv1.Edge {
	typeParams := indexRustTypeParams(nodes)
	var edges []*irv1.Edge
	for _, node := range nodes {
		if node == nil ||
			(node.Type != irv1.NodeType_NODE_TYPE_METHOD && node.Type != irv1.NodeType_NODE_TYPE_FUNCTION) {
			continue
		}
		detail := strings.TrimSpace(node.Properties["detail"])
		if detail == "" {
			continue
		}
		edges = append(edges, rustAccepts(node, detail, nodes, typeParams)...)
		if edge := rustReturns(node, detail, nodes, typeParams); edge != nil {
			edges = append(edges, edge)
		}
	}
	return edges
}

func parseFieldSignatures(nodes []*irv1.Node) []*irv1.Edge {
	typeParams := indexRustTypeParams(nodes)
	var edges []*irv1.Edge
	for _, node := range nodes {
		if node == nil || node.Type != irv1.NodeType_NODE_TYPE_FIELD {
			continue
		}
		if edge := rustFieldOfType(node, nodes, typeParams); edge != nil {
			edges = append(edges, edge)
		}
	}
	return edges
}

func rustAccepts(method *irv1.Node, detail string, nodes []*irv1.Node, typeParams map[string]*irv1.Node) []*irv1.Edge {
	match := reRustFnParams.FindStringSubmatch(detail)
	if len(match) < 2 || strings.TrimSpace(match[1]) == "" {
		return nil
	}

	params := splitRustParamTypes(match[1])
	edges := make([]*irv1.Edge, 0, len(params))
	paramIndex := 0
	for _, rawParam := range params {
		paramName, rawType, isReceiver := rustParamType(rawParam)
		if isReceiver {
			continue
		}
		targetID, isExternal := resolveRustTypeID(method, rawType, nodes, typeParams)
		if targetID == "" {
			continue
		}
		props := map[string]string{
			"provenance":  "static",
			"param_index": strconv.Itoa(paramIndex),
			"is_external": boolString(isExternal),
		}
		if paramName != "" {
			props["param_name"] = paramName
		}
		edges = append(edges, &irv1.Edge{
			SourceId:   method.Id,
			TargetId:   targetID,
			Type:       irv1.EdgeType_EDGE_TYPE_ACCEPTS,
			Properties: props,
		})
		paramIndex++
	}
	return edges
}

func rustReturns(method *irv1.Node, detail string, nodes []*irv1.Node, typeParams map[string]*irv1.Node) *irv1.Edge {
	match := reRustFnReturn.FindStringSubmatch(detail)
	if len(match) < 2 {
		return nil
	}
	rawType := strings.Trim(strings.TrimSpace(match[1]), ";")
	if rawType == "" || rawType == "()" {
		return nil
	}
	targetID, isExternal := resolveRustTypeID(method, rawType, nodes, typeParams)
	if targetID == "" {
		return nil
	}
	return &irv1.Edge{
		SourceId: method.Id,
		TargetId: targetID,
		Type:     irv1.EdgeType_EDGE_TYPE_RETURNS,
		Properties: map[string]string{
			"provenance":  "static",
			"is_external": boolString(isExternal),
		},
	}
}

func rustFieldOfType(field *irv1.Node, nodes []*irv1.Node, typeParams map[string]*irv1.Node) *irv1.Edge {
	detail := strings.TrimSpace(field.Properties["detail"])
	if detail == "" {
		return nil
	}
	match := reRustFieldType.FindStringSubmatch(detail)
	if len(match) < 2 {
		return nil
	}
	rawType := strings.TrimSpace(match[1])
	if idx := strings.Index(rawType, ": "); idx >= 0 {
		rawType = strings.TrimSpace(rawType[idx+1:])
	}
	targetID, isExternal := resolveRustTypeID(field, rawType, nodes, typeParams)
	if targetID == "" {
		return nil
	}
	return &irv1.Edge{
		SourceId: field.Id,
		TargetId: targetID,
		Type:     irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE,
		Properties: map[string]string{
			"provenance":  "static",
			"is_external": boolString(isExternal),
		},
	}
}

func splitRustParamTypes(s string) []string {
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
		case ',':
			if depthAngle == 0 && depthParen == 0 {
				if item := strings.TrimSpace(s[start:i]); item != "" {
					out = append(out, item)
				}
				start = i + 1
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

func rustParamType(param string) (string, string, bool) {
	param = strings.TrimSpace(param)
	if isRustReceiver(param) {
		return "", "", true
	}
	if idx := topLevelRustColon(param); idx >= 0 {
		name := strings.TrimSpace(param[:idx])
		if isRustReceiver(name) || strings.TrimPrefix(name, "mut ") == "self" {
			return "", "", true
		}
		return strings.TrimPrefix(name, "mut "), strings.TrimSpace(param[idx+1:]), false
	}
	return "", param, false
}

func topLevelRustColon(s string) int {
	depthAngle := 0
	depthParen := 0
	for i := 0; i < len(s); i++ {
		switch s[i] {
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
		case ':':
			if depthAngle == 0 && depthParen == 0 {
				prevColon := i > 0 && s[i-1] == ':'
				nextColon := i+1 < len(s) && s[i+1] == ':'
				if !prevColon && !nextColon {
					return i
				}
			}
		}
	}
	return -1
}

func isRustReceiver(s string) bool {
	s = strings.TrimSpace(s)
	s = strings.TrimPrefix(s, "mut ")
	if s == "self" {
		return true
	}
	s = strings.TrimPrefix(s, "&")
	if strings.HasPrefix(s, "'") {
		parts := strings.Fields(s)
		if len(parts) > 1 {
			s = strings.Join(parts[1:], " ")
		}
	}
	s = strings.TrimSpace(strings.TrimPrefix(s, "mut "))
	return s == "self"
}

func indexRustTypeParams(nodes []*irv1.Node) map[string]*irv1.Node {
	typeParams := make(map[string]*irv1.Node)
	for _, node := range nodes {
		if node == nil || node.Type != irv1.NodeType_NODE_TYPE_TYPE_PARAM {
			continue
		}
		parentID := node.Properties["parent_id"]
		if parentID != "" {
			typeParams[parentID+"::"+node.Name] = node
		}
		if _, exists := typeParams[node.Name]; !exists {
			typeParams[node.Name] = node
		}
	}
	return typeParams
}

func resolveRustTypeID(host *irv1.Node, rawType string, nodes []*irv1.Node, typeParams map[string]*irv1.Node) (string, bool) {
	typeName := baseRustTypeName(rawType)
	if typeName == "" || typeName == "()" {
		return "", false
	}
	if primitiveRustType(typeName) {
		return "primitive:" + typeName, false
	}
	if typeName == "Self" && host != nil {
		if parentID := host.Properties["parent_id"]; parentID != "" {
			return parentID, false
		}
	}
	if host != nil {
		if tp := typeParams[host.Id+"::"+typeName]; tp != nil {
			return tp.Id, false
		}
		if parentID := host.Properties["parent_id"]; parentID != "" {
			if tp := typeParams[parentID+"::"+typeName]; tp != nil {
				return tp.Id, false
			}
		}
	}
	if tp := typeParams[typeName]; tp != nil {
		return tp.Id, false
	}
	targetID, found := resolveRustNodeID(typeName, fileNodeFromHost(host), nodes, rustTypeSourceTypes()...)
	if targetID != "" {
		return targetID, !found
	}
	return "class:" + typeName, true
}

func baseRustTypeName(rawType string) string {
	t := strings.TrimSpace(rawType)
	t = strings.Trim(strings.TrimSuffix(t, ";"), " ")
	t = strings.TrimPrefix(t, "impl ")
	t = strings.TrimPrefix(t, "dyn ")
	for strings.HasPrefix(t, "&") {
		t = strings.TrimSpace(strings.TrimPrefix(t, "&"))
		if strings.HasPrefix(t, "'") {
			parts := strings.Fields(t)
			if len(parts) > 1 {
				t = strings.Join(parts[1:], " ")
			}
		}
		t = strings.TrimSpace(strings.TrimPrefix(t, "mut "))
	}
	t = strings.TrimPrefix(t, "mut ")
	if idx := strings.Index(t, "<"); idx >= 0 {
		t = t[:idx]
	}
	if idx := strings.Index(t, "["); idx >= 0 {
		t = t[:idx]
	}
	return strings.TrimSpace(t)
}

func primitiveRustType(typeName string) bool {
	switch typeName {
	case "bool", "char", "str",
		"u8", "u16", "u32", "u64", "u128", "usize",
		"i8", "i16", "i32", "i64", "i128", "isize",
		"f32", "f64":
		return true
	default:
		return false
	}
}

func fileNodeFromHost(host *irv1.Node) *irv1.Node {
	if host == nil {
		return nil
	}
	props := map[string]string{}
	if crate := host.Properties["crate"]; crate != "" {
		props["crate"] = crate
	} else if crate := crateFromModule(host.Properties["module"]); crate != "" {
		props["crate"] = crate
	}
	if filePath := host.Properties["file_path"]; filePath != "" {
		props["file_path"] = filePath
	}
	return &irv1.Node{Properties: props}
}

func crateFromModule(module string) string {
	if module == "" {
		return ""
	}
	if idx := strings.Index(module, "::"); idx >= 0 {
		return module[:idx]
	}
	return module
}
