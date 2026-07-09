package golang

import (
	"fmt"
	"path/filepath"
	"strings"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// appendParametersAndTypeRels generates Parameter/Result nodes and
// ACCEPTS/RETURNS edges from function signatures in the AnalysisResult.
// It also generates DECLARES edges from File → declared entities.
func appendParametersAndTypeRels(ir *irv1.AnalysisResult, result *AnalysisResult) {
	nodeIDs := make(map[string]bool, len(ir.Nodes))
	for _, n := range ir.Nodes {
		nodeIDs[n.Id] = true
	}

	var paramCount, resultCount, acceptsCount, returnsCount, declaresCount int64

	addNode := func(node *irv1.Node) {
		if nodeIDs[node.Id] {
			return
		}
		ir.Nodes = append(ir.Nodes, node)
		nodeIDs[node.Id] = true
	}

	for _, pkg := range result.Packages {
		// --- DECLARES edges: File → entities declared in that file ---
		// Build file path → file node ID mapping
		fileNodeByPath := make(map[string]string)
		for _, filePath := range pkg.Files {
			baseName := filepath.Base(filePath)
			fileNodeID := fmt.Sprintf("file:%s/%s", pkg.PkgPath, baseName)
			fileNodeByPath[filePath] = fileNodeID
		}

		emitDeclares := func(position, entityID string) {
			if position == "" {
				return
			}
			// Extract file path from position "file.go:10:5"
			filePath := extractFilePath(position)
			if filePath == "" {
				return
			}
			fileNodeID, ok := fileNodeByPath[filePath]
			if !ok {
				return
			}
			if !nodeIDs[fileNodeID] || !nodeIDs[entityID] {
				return
			}
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId: fileNodeID,
				TargetId: entityID,
				Type:     irv1.EdgeType_EDGE_TYPE_DECLARES,
			})
			declaresCount++
		}

		// Emit DECLARES for structs and their methods
		for _, s := range pkg.Structs {
			structID := fmt.Sprintf("struct:%s.%s", pkg.PkgPath, s.Name)
			emitDeclares(s.Position, structID)
			for i := range s.Methods {
				m := s.Methods[i]
				methodID := methodNodeID(pkg.PkgPath, s.Name, m.Name)
				emitDeclares(m.Position, methodID)
				emitParamsAndResults(ir, &s.Methods[i], methodID, pkg.PkgPath, nodeIDs, addNode,
					&paramCount, &resultCount, &acceptsCount, &returnsCount)
			}
		}

		// Emit DECLARES for named types and their methods
		for i := range pkg.NamedTypes {
			nt := pkg.NamedTypes[i]
			typeID := fmt.Sprintf("type:%s.%s", pkg.PkgPath, nt.Name)
			emitDeclares(nt.Position, typeID)
			for j := range nt.Methods {
				m := nt.Methods[j]
				methodID := methodNodeID(pkg.PkgPath, nt.Name, m.Name)
				emitDeclares(m.Position, methodID)
				emitParamsAndResults(ir, &nt.Methods[j], methodID, pkg.PkgPath, nodeIDs, addNode,
					&paramCount, &resultCount, &acceptsCount, &returnsCount)
			}
		}

		// Emit DECLARES for interfaces
		for _, iface := range pkg.Interfaces {
			ifaceID := fmt.Sprintf("interface:%s.%s", pkg.PkgPath, iface.Name)
			emitDeclares(iface.Position, ifaceID)
		}

		// Emit DECLARES + params/results for functions
		for i := range pkg.Functions {
			f := pkg.Functions[i]
			funcID := functionNodeID(pkg.PkgPath, f.Name)
			emitDeclares(f.Position, funcID)
			emitParamsAndResults(ir, &pkg.Functions[i], funcID, pkg.PkgPath, nodeIDs, addNode,
				&paramCount, &resultCount, &acceptsCount, &returnsCount)
		}

		// Emit DECLARES for variables and constants
		for _, v := range pkg.Variables {
			varID := variableNodeID(pkg.PkgPath, v.Name)
			emitDeclares(v.Position, varID)
		}
		for _, c := range pkg.Constants {
			constID := fmt.Sprintf("const:%s.%s", pkg.PkgPath, c.Name)
			emitDeclares(c.Position, constID)
		}
	}

	// Update metrics
	if ir.Metrics != nil {
		ir.Metrics.TotalNodes += paramCount + resultCount
		ir.Metrics.TotalEdges += acceptsCount + returnsCount + declaresCount

		if ir.Metrics.NodesByType == nil {
			ir.Metrics.NodesByType = make(map[string]int64)
		}
		ir.Metrics.NodesByType["PARAMETER"] += paramCount
		ir.Metrics.NodesByType["RESULT"] += resultCount

		if ir.Metrics.EdgesByType == nil {
			ir.Metrics.EdgesByType = make(map[string]int64)
		}
		ir.Metrics.EdgesByType["ACCEPTS"] += acceptsCount
		ir.Metrics.EdgesByType["RETURNS"] += returnsCount
		ir.Metrics.EdgesByType["DECLARES"] += declaresCount
	}
}

// emitParamsAndResults generates Parameter/Result nodes and ACCEPTS/RETURNS/CONTAINS edges
// for a single function or method.
func emitParamsAndResults(
	ir *irv1.AnalysisResult,
	fn *FunctionInfo,
	funcNodeID string,
	pkgPath string,
	nodeIDs map[string]bool,
	addNode func(*irv1.Node),
	paramCount, resultCount, acceptsCount, returnsCount *int64,
) {
	// Parameter nodes
	for _, p := range fn.Params {
		paramID := fmt.Sprintf("param:%s:%d", funcNodeID, p.Index)
		props := map[string]string{
			"type":  p.TypeName,
			"index": fmt.Sprintf("%d", p.Index),
		}
		if p.Index == len(fn.Params)-1 && fn.Variadic {
			props["variadic"] = "true"
		}
		addNode(&irv1.Node{
			Id:            paramID,
			Type:          irv1.NodeType_NODE_TYPE_PARAMETER,
			Name:          p.Name,
			QualifiedName: fmt.Sprintf("%s:param:%d", funcNodeID, p.Index),
			Properties:    props,
		})
		*paramCount++

		// DEFINES: function → parameter（成员所属，非容器组织）。
		// CONTAINS 不允许 PARAMETER 作 target，DEFINES 显式允许 FUNCTION/METHOD 定义 PARAMETER/RESULT（ADR-0004）。
		ir.Edges = append(ir.Edges, &irv1.Edge{
			SourceId:   funcNodeID,
			TargetId:   paramID,
			Type:       irv1.EdgeType_EDGE_TYPE_DEFINES,
			Properties: map[string]string{"index": fmt.Sprintf("%d", p.Index)},
		})

		// ACCEPTS: parameter → its named type (cardinality many-to-one：一个参数一个
		// 类型）。ADR-0004 §ACCEPTS 明示 source_types=[PARAMETER]，老版本错把 source
		// 写成 funcNodeID，导致一个多参数方法发多条 ACCEPTS 出边，被 SHACL
		// source_out_degree_strict_one 拦截（prometheus discovery.Manager.updateGroup 实测）。
		emitTypeRefEdge(ir, paramID, p.TypeName, pkgPath, nodeIDs,
			irv1.EdgeType_EDGE_TYPE_ACCEPTS,
			map[string]string{"param_index": fmt.Sprintf("%d", p.Index), "param_name": p.Name},
			acceptsCount)
	}

	// Result nodes
	for _, r := range fn.Results {
		resultID := fmt.Sprintf("result:%s:%d", funcNodeID, r.Index)
		addNode(&irv1.Node{
			Id:            resultID,
			Type:          irv1.NodeType_NODE_TYPE_RESULT,
			Name:          r.Name,
			QualifiedName: fmt.Sprintf("%s:result:%d", funcNodeID, r.Index),
			Properties: map[string]string{
				"type":  r.TypeName,
				"index": fmt.Sprintf("%d", r.Index),
			},
		})
		*resultCount++

		// DEFINES: function → result（同 parameter 的处理，CONTAINS 不允许 RESULT 作 target）。
		ir.Edges = append(ir.Edges, &irv1.Edge{
			SourceId:   funcNodeID,
			TargetId:   resultID,
			Type:       irv1.EdgeType_EDGE_TYPE_DEFINES,
			Properties: map[string]string{"index": fmt.Sprintf("%d", r.Index)},
		})

		// RETURNS: function → result's named type
		emitTypeRefEdge(ir, funcNodeID, r.TypeName, pkgPath, nodeIDs,
			irv1.EdgeType_EDGE_TYPE_RETURNS,
			map[string]string{"result_index": fmt.Sprintf("%d", r.Index)},
			returnsCount)
	}
}

// emitTypeRefEdge creates an edge from a function to a named type node
// if the type string resolves to a known node in the IR.
func emitTypeRefEdge(
	ir *irv1.AnalysisResult,
	sourceID string,
	typeName string,
	defaultPkg string,
	nodeIDs map[string]bool,
	edgeType irv1.EdgeType,
	props map[string]string,
	counter *int64,
) {
	// Strip pointer, slice, map, channel wrappers to find the named type
	coreType := stripTypeWrappers(typeName)
	if coreType == "" || isBuiltinType(coreType) {
		return
	}

	pkg, name := resolveQualifiedTypeName(coreType, defaultPkg)
	if name == "" {
		return
	}

	// Try to find the type node
	for _, prefix := range []string{"struct", "interface", "type", "alias"} {
		candidateID := fmt.Sprintf("%s:%s.%s", prefix, pkg, name)
		if nodeIDs[candidateID] {
			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId:   sourceID,
				TargetId:   candidateID,
				Type:       edgeType,
				Properties: props,
			})
			*counter++
			return
		}
	}
}

// stripTypeWrappers removes *, [], map[...], chan, <-chan, chan<- prefixes to
// get the core named type.
func stripTypeWrappers(t string) string {
	t = strings.TrimSpace(t)
	for {
		switch {
		case strings.HasPrefix(t, "*"):
			t = t[1:]
		case strings.HasPrefix(t, "[]"):
			t = t[2:]
		case strings.HasPrefix(t, "map["):
			// Skip to the value type: map[K]V → V
			depth := 0
			for i, ch := range t {
				if ch == '[' {
					depth++
				} else if ch == ']' {
					depth--
					if depth == 0 {
						t = t[i+1:]
						break
					}
				}
			}
		case strings.HasPrefix(t, "chan "):
			t = t[4:]
		case strings.HasPrefix(t, "chan<- "):
			t = t[6:]
		case strings.HasPrefix(t, "<-chan "):
			t = t[6:]
		case strings.HasPrefix(t, "func("):
			return "" // function types are not named type references
		default:
			return t
		}
	}
}

// isBuiltinType returns true for Go built-in types that should not generate
// type reference edges.
func isBuiltinType(t string) bool {
	switch t {
	case "bool", "byte", "rune",
		"int", "int8", "int16", "int32", "int64",
		"uint", "uint8", "uint16", "uint32", "uint64", "uintptr",
		"float32", "float64",
		"complex64", "complex128",
		"string", "error", "any",
		"comparable":
		return true
	}
	return false
}

// extractFilePath extracts the file path from a Go position string "file.go:10:5".
func extractFilePath(pos string) string {
	if pos == "" {
		return ""
	}
	// Parse from right, stripping :line:col
	remaining := pos
	for range 2 {
		i := strings.LastIndex(remaining, ":")
		if i <= 0 {
			break
		}
		// Check if suffix is numeric
		allDigits := true
		for _, ch := range remaining[i+1:] {
			if ch < '0' || ch > '9' {
				allDigits = false
				break
			}
		}
		if !allDigits {
			break
		}
		remaining = remaining[:i]
	}
	return remaining
}
