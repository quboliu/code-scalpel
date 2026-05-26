package golang

import (
	"fmt"
	"go/types"

	"golang.org/x/tools/go/packages"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// ImplementsEdge records that a concrete type implements an interface.
type ImplementsEdge struct {
	TypeID      string // e.g. struct:pkg.TypeName
	InterfaceID string // e.g. interface:pkg.IfaceName
	ViaPointer  bool   // true if only *T (not T) satisfies the interface
}

// extractImplements checks all named types in the analysed packages against
// all interfaces in those packages and emits IMPLEMENTS edges.
func extractImplements(pkgs []*packages.Package) []ImplementsEdge {
	// Collect all interfaces and all concrete named types from analysed packages.
	type namedInfo struct {
		obj   *types.TypeName
		named *types.Named
		pkg   string
	}
	var ifaces []namedInfo
	var concretes []namedInfo

	for _, pkg := range pkgs {
		scope := pkg.Types.Scope()
		for _, name := range scope.Names() {
			obj := scope.Lookup(name)
			tn, ok := obj.(*types.TypeName)
			if !ok {
				continue
			}
			named, ok := tn.Type().(*types.Named)
			if !ok {
				continue
			}
			info := namedInfo{obj: tn, named: named, pkg: pkg.PkgPath}
			if _, isIface := named.Underlying().(*types.Interface); isIface {
				ifaces = append(ifaces, info)
			} else {
				concretes = append(concretes, info)
			}
		}
	}

	var edges []ImplementsEdge

	for _, iface := range ifaces {
		ifaceType, ok := iface.named.Underlying().(*types.Interface)
		if !ok || ifaceType.Empty() {
			continue // skip empty interfaces (any)
		}
		ifaceID := fmt.Sprintf("interface:%s.%s", iface.pkg, iface.obj.Name())

		for _, concrete := range concretes {
			T := concrete.named
			ptrT := types.NewPointer(T)

			viaValue := types.Implements(T, ifaceType)
			viaPointer := !viaValue && types.Implements(ptrT, ifaceType)

			if viaValue || viaPointer {
				typePrefix := "struct"
				if _, isSt := T.Underlying().(*types.Struct); !isSt {
					typePrefix = "type"
				}
				typeID := fmt.Sprintf("%s:%s.%s", typePrefix, concrete.pkg, concrete.obj.Name())

				edges = append(edges, ImplementsEdge{
					TypeID:      typeID,
					InterfaceID: ifaceID,
					ViaPointer:  viaPointer,
				})
			}
		}
	}

	return edges
}

// appendImplementsToIR adds IMPLEMENTS edges to the IR result.
func appendImplementsToIR(ir *irv1.AnalysisResult, edges []ImplementsEdge) {
	if len(edges) == 0 {
		return
	}

	// Build set of existing node IDs.
	nodeIDs := make(map[string]bool, len(ir.Nodes))
	for _, n := range ir.Nodes {
		nodeIDs[n.Id] = true
	}

	var count int64
	for _, edge := range edges {
		if !nodeIDs[edge.TypeID] || !nodeIDs[edge.InterfaceID] {
			continue
		}
		// v1.1 P1.2 synthesized edges 收口：Go interface implementation 是编译器
		// 推导出来的（duck-typed），不是源码显式声明。按 ADR-0001 §2.5 provenance
		// 标 "heuristic_go_interface_implements"，agent 解读时能区分静态铁证 vs 启发式。
		props := map[string]string{
			"provenance": "heuristic_go_interface_implements",
		}
		if edge.ViaPointer {
			props["via_pointer"] = "true"
		}
		ir.Edges = append(ir.Edges, &irv1.Edge{
			SourceId:   edge.TypeID,
			TargetId:   edge.InterfaceID,
			Type:       irv1.EdgeType_EDGE_TYPE_IMPLEMENTS,
			Properties: props,
		})
		count++
	}

	if ir.Metrics != nil {
		ir.Metrics.TotalEdges += count
		if ir.Metrics.EdgesByType == nil {
			ir.Metrics.EdgesByType = make(map[string]int64)
		}
		ir.Metrics.EdgesByType["IMPLEMENTS"] += count
	}
}
