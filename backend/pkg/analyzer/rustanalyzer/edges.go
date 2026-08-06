package rustanalyzer

import (
	"regexp"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var (
	reRustImpl       = regexp.MustCompile(`(?m)^\s*impl(?:<[^>]+>)?\s+([\w:]+(?:<[^>]+>)?)\s+for\s+([\w:]+(?:<[^>]+>)?)`)
	reRustSupertrait = regexp.MustCompile(`(?m)^\s*(?:pub\s+)?trait\s+([\w]+)(?:<[^>]+>)?\s*:\s*([^{]+?)\s*(?:where|{)`)
)

func containsEdges(nodes []*irv1.Node, fileNode *irv1.Node) []*irv1.Edge {
	if fileNode == nil {
		return nil
	}

	byID := nodesByID(nodes)
	edges := make([]*irv1.Edge, 0)
	for _, node := range nodes {
		if node == nil {
			continue
		}
		parentID := node.Properties["parent_id"]
		if parentID == "" {
			if node.Type == irv1.NodeType_NODE_TYPE_MODULE {
				edges = append(edges, staticEdge(fileNode.Id, node.Id, irv1.EdgeType_EDGE_TYPE_CONTAINS))
			}
			continue
		}

		parent := byID[parentID]
		if parent == nil {
			continue
		}
		if parent.Type == irv1.NodeType_NODE_TYPE_MODULE && node.Type == irv1.NodeType_NODE_TYPE_MODULE {
			edges = append(edges, staticEdge(parent.Id, node.Id, irv1.EdgeType_EDGE_TYPE_CONTAINS))
			continue
		}
		if isRustTypeContainer(parent) && isRustContainedMember(node) {
			edges = append(edges, staticEdge(parent.Id, node.Id, irv1.EdgeType_EDGE_TYPE_CONTAINS))
		}
	}
	return edges
}

func declaresEdges(nodes []*irv1.Node, fileNode *irv1.Node) []*irv1.Edge {
	if fileNode == nil {
		return nil
	}

	edges := make([]*irv1.Edge, 0)
	for _, node := range nodes {
		if node == nil || node.Properties["parent_id"] != "" {
			continue
		}
		if isRustTopLevelDeclaration(node) {
			edges = append(edges, staticEdge(fileNode.Id, node.Id, irv1.EdgeType_EDGE_TYPE_DECLARES))
		}
	}
	return edges
}

func implementsEdges(contents []byte, fileNode *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
	matches := reRustImpl.FindAllSubmatch(contents, -1)
	edges := make([]*irv1.Edge, 0, len(matches))
	for _, match := range matches {
		traitName := stripRustGeneric(string(match[1]))
		typeName := stripRustGeneric(string(match[2]))
		sourceID, _ := resolveRustNodeID(typeName, fileNode, nodes, rustTypeSourceTypes()...)
		if sourceID == "" {
			sourceID = "class:" + typeName
		}

		targetID, found := resolveRustNodeID(traitName, fileNode, nodes, irv1.NodeType_NODE_TYPE_INTERFACE)
		if targetID == "" {
			targetID = "class:" + traitName
		}
		edges = append(edges, &irv1.Edge{
			SourceId: sourceID,
			TargetId: targetID,
			Type:     irv1.EdgeType_EDGE_TYPE_IMPLEMENTS,
			Properties: map[string]string{
				"provenance":  "heuristic_rust_impl_regex",
				"is_external": boolString(!found),
			},
		})
	}
	return edges
}

func extendsEdges(contents []byte, fileNode *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
	matches := reRustSupertrait.FindAllSubmatch(contents, -1)
	edges := make([]*irv1.Edge, 0, len(matches))
	for _, match := range matches {
		sourceName := stripRustGeneric(string(match[1]))
		sourceID, _ := resolveRustNodeID(sourceName, fileNode, nodes, irv1.NodeType_NODE_TYPE_INTERFACE)
		if sourceID == "" {
			sourceID = "class:" + sourceName
		}

		for _, super := range strings.Split(string(match[2]), "+") {
			targetName := stripRustGeneric(super)
			if targetName == "" {
				continue
			}
			targetID, found := resolveRustNodeID(targetName, fileNode, nodes, irv1.NodeType_NODE_TYPE_INTERFACE)
			if targetID == "" {
				targetID = "class:" + targetName
			}
			edges = append(edges, &irv1.Edge{
				SourceId: sourceID,
				TargetId: targetID,
				Type:     irv1.EdgeType_EDGE_TYPE_EXTENDS,
				Properties: map[string]string{
					"provenance":  "heuristic_rust_supertrait_regex",
					"is_external": boolString(!found),
				},
			})
		}
	}
	return edges
}

func nodesByID(nodes []*irv1.Node) map[string]*irv1.Node {
	byID := make(map[string]*irv1.Node, len(nodes))
	for _, node := range nodes {
		if node == nil {
			continue
		}
		byID[node.Id] = node
	}
	return byID
}

func isRustTypeContainer(node *irv1.Node) bool {
	switch node.Type {
	case irv1.NodeType_NODE_TYPE_STRUCT, irv1.NodeType_NODE_TYPE_ENUM, irv1.NodeType_NODE_TYPE_INTERFACE:
		return true
	default:
		return false
	}
}

func isRustContainedMember(node *irv1.Node) bool {
	switch node.Type {
	case irv1.NodeType_NODE_TYPE_METHOD, irv1.NodeType_NODE_TYPE_FIELD, irv1.NodeType_NODE_TYPE_TYPE_PARAM:
		return true
	case irv1.NodeType_NODE_TYPE_CONSTANT:
		return node.Properties["is_enum_member"] == "true"
	default:
		return false
	}
}

func isRustTopLevelDeclaration(node *irv1.Node) bool {
	switch node.Type {
	case irv1.NodeType_NODE_TYPE_STRUCT, irv1.NodeType_NODE_TYPE_ENUM, irv1.NodeType_NODE_TYPE_INTERFACE, irv1.NodeType_NODE_TYPE_FUNCTION:
		return true
	default:
		return false
	}
}

func rustTypeSourceTypes() []irv1.NodeType {
	return []irv1.NodeType{
		irv1.NodeType_NODE_TYPE_STRUCT,
		irv1.NodeType_NODE_TYPE_ENUM,
		irv1.NodeType_NODE_TYPE_INTERFACE,
	}
}

func resolveRustNodeID(name string, fileNode *irv1.Node, nodes []*irv1.Node, allowedTypes ...irv1.NodeType) (string, bool) {
	name = normalizeRustPath(name, fileNode)
	if name == "" {
		return "", false
	}
	simple := rustSimpleName(name)
	for _, node := range nodes {
		if !nodeTypeAllowed(node, allowedTypes) {
			continue
		}
		if node.QualifiedName == name {
			return node.Id, true
		}
	}
	for _, node := range nodes {
		if !nodeTypeAllowed(node, allowedTypes) {
			continue
		}
		if strings.HasSuffix(node.QualifiedName, "::"+name) {
			return node.Id, true
		}
	}
	for _, node := range nodes {
		if !nodeTypeAllowed(node, allowedTypes) {
			continue
		}
		if node.Name == simple || rustSimpleName(node.QualifiedName) == simple {
			return node.Id, true
		}
	}
	return "", false
}

func normalizeRustPath(name string, fileNode *irv1.Node) string {
	name = strings.TrimSpace(name)
	name = strings.TrimPrefix(name, "::")
	if fileNode != nil && strings.HasPrefix(name, "crate::") {
		if crate := fileNode.Properties["crate"]; crate != "" {
			return crate + strings.TrimPrefix(name, "crate")
		}
	}
	return name
}

func nodeTypeAllowed(node *irv1.Node, allowedTypes []irv1.NodeType) bool {
	if node == nil {
		return false
	}
	if len(allowedTypes) == 0 {
		return true
	}
	for _, nodeType := range allowedTypes {
		if node.Type == nodeType {
			return true
		}
	}
	return false
}

func stripRustGeneric(name string) string {
	name = strings.TrimSpace(name)
	if idx := strings.Index(name, "<"); idx >= 0 {
		name = name[:idx]
	}
	return strings.TrimSpace(name)
}

func rustSimpleName(name string) string {
	name = stripRustGeneric(name)
	parts := strings.Split(name, "::")
	return parts[len(parts)-1]
}

func boolString(v bool) string {
	if v {
		return "true"
	}
	return "false"
}
