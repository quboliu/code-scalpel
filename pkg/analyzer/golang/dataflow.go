package golang

import (
	"fmt"
	"go/types"
	"strings"

	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/ssa"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// DataFlowInfo holds all data flow edges extracted from SSA.
type DataFlowInfo struct {
	Edges []DataFlowEdge
}

// DataFlowEdge represents a single data flow relationship between a function
// and a field or global variable.
type DataFlowEdge struct {
	FunctionID string // source: func:pkg.Name or method:pkg.Type.Name
	TargetID   string // target: field:pkg.Type.Field or var:pkg.Name
	IsWrite    bool   // true = WRITES, false = READS
}

// extractDataFlow analyses SSA instructions to find field and global variable
// reads/writes within each function. The result is a deduplicated set of
// function→field/variable edges.
func extractDataFlow(prog *ssa.Program, pkgs []*packages.Package) *DataFlowInfo {
	pkgPaths := make(map[string]bool, len(pkgs))
	for _, pkg := range pkgs {
		pkgPaths[pkg.PkgPath] = true
	}

	type edgeKey struct {
		funcID   string
		targetID string
		isWrite  bool
	}
	seen := make(map[edgeKey]bool)
	var edges []DataFlowEdge

	addEdge := func(funcID, targetID string, isWrite bool) {
		k := edgeKey{funcID, targetID, isWrite}
		if seen[k] {
			return
		}
		seen[k] = true
		edges = append(edges, DataFlowEdge{
			FunctionID: funcID,
			TargetID:   targetID,
			IsWrite:    isWrite,
		})
	}

	// Iterate all functions in analysed packages.
	for _, pkg := range prog.AllPackages() {
		if pkg.Pkg == nil {
			continue
		}
		pkgPath := pkg.Pkg.Path()
		if !pkgPaths[pkgPath] {
			continue
		}

		for _, member := range pkg.Members {
			switch m := member.(type) {
			case *ssa.Function:
				funcID := fmt.Sprintf("func:%s.%s", pkgPath, m.Name())
				extractFuncDataFlow(m, funcID, addEdge)

			case *ssa.Type:
				named := m.Object().Type()
				for _, t := range []types.Type{named, types.NewPointer(named)} {
					mset := prog.MethodSets.MethodSet(t)
					for i := 0; i < mset.Len(); i++ {
						sel := mset.At(i)
						fn := prog.MethodValue(sel)
						if fn == nil || fn.Blocks == nil {
							continue
						}
						recv := baseTypeName(sel.Recv().String())
						funcID := fmt.Sprintf("method:%s.%s.%s", pkgPath, recv, fn.Name())
						extractFuncDataFlow(fn, funcID, addEdge)
					}
				}
			}
		}
	}

	return &DataFlowInfo{Edges: edges}
}

// extractFuncDataFlow scans a single SSA function for field accesses and
// global variable references.
func extractFuncDataFlow(fn *ssa.Function, funcID string, addEdge func(string, string, bool)) {
	if fn == nil || len(fn.Blocks) == 0 {
		return
	}

	for _, block := range fn.Blocks {
		for _, instr := range block.Instrs {
			switch v := instr.(type) {
			case *ssa.FieldAddr:
				fieldID := resolveFieldID(v)
				if fieldID == "" {
					continue
				}
				if isStoredTo(v) {
					addEdge(funcID, fieldID, true)
				} else {
					addEdge(funcID, fieldID, false)
				}

			case *ssa.Store:
				// Check if we're storing to a global variable.
				if g, ok := v.Addr.(*ssa.Global); ok {
					varID := resolveGlobalID(g)
					if varID != "" {
						addEdge(funcID, varID, true)
					}
				}

			case *ssa.UnOp:
				// Load from global → READS.
				if g, ok := v.X.(*ssa.Global); ok && v.Op.String() == "*" {
					varID := resolveGlobalID(g)
					if varID != "" {
						addEdge(funcID, varID, false)
					}
				}

			case *ssa.MapUpdate:
				// Map write → WRITES to the map's global variable.
				if g, ok := v.Map.(*ssa.Global); ok {
					varID := resolveGlobalID(g)
					if varID != "" {
						addEdge(funcID, varID, true)
					}
				}

			case *ssa.Lookup:
				// Map/string read → READS from the global variable.
				if g, ok := v.X.(*ssa.Global); ok {
					varID := resolveGlobalID(g)
					if varID != "" {
						addEdge(funcID, varID, false)
					}
				}
			}
		}
	}
}

// resolveFieldID maps an ssa.FieldAddr to the IR field node ID
// (e.g. "field:pkg.StructName.FieldName").
func resolveFieldID(fa *ssa.FieldAddr) string {
	ptrType, ok := fa.X.Type().(*types.Pointer)
	if !ok {
		return ""
	}
	named, ok := ptrType.Elem().(*types.Named)
	if !ok {
		return ""
	}
	obj := named.Obj()
	if obj == nil || obj.Pkg() == nil {
		return ""
	}
	st, ok := named.Underlying().(*types.Struct)
	if !ok {
		return ""
	}
	if fa.Field < 0 || fa.Field >= st.NumFields() {
		return ""
	}
	field := st.Field(fa.Field)
	return fmt.Sprintf("field:%s.%s.%s", obj.Pkg().Path(), obj.Name(), field.Name())
}

// resolveGlobalID maps an ssa.Global to the IR variable node ID.
func resolveGlobalID(g *ssa.Global) string {
	if g.Pkg == nil || g.Pkg.Pkg == nil {
		return ""
	}
	return fmt.Sprintf("var:%s.%s", g.Pkg.Pkg.Path(), g.Name())
}

// isStoredTo checks whether the FieldAddr result is used as the address of a Store.
func isStoredTo(fa *ssa.FieldAddr) bool {
	refs := fa.Referrers()
	if refs == nil {
		return false
	}
	for _, ref := range *refs {
		if store, ok := ref.(*ssa.Store); ok && store.Addr == fa {
			return true
		}
	}
	return false
}

// appendDataFlowToIR converts data flow edges into READS/WRITES IR edges.
// It also creates Variable nodes for global variables that don't yet exist in the IR.
func appendDataFlowToIR(ir *irv1.AnalysisResult, df *DataFlowInfo) {
	if df == nil || len(df.Edges) == 0 {
		return
	}

	// Build set of existing node IDs for quick lookup.
	nodeIDs := make(map[string]bool, len(ir.Nodes))
	for _, n := range ir.Nodes {
		nodeIDs[n.Id] = true
	}

	// Create Variable nodes for globals referenced by data flow edges.
	for _, edge := range df.Edges {
		if nodeIDs[edge.TargetID] {
			continue
		}
		if !strings.HasPrefix(edge.TargetID, "var:") {
			continue
		}
		// Extract name from "var:pkg.Name"
		qualifiedName := strings.TrimPrefix(edge.TargetID, "var:")
		name := qualifiedName
		if dot := strings.LastIndex(qualifiedName, "."); dot >= 0 {
			name = qualifiedName[dot+1:]
		}
		ir.Nodes = append(ir.Nodes, &irv1.Node{
			Id:            edge.TargetID,
			Type:          irv1.NodeType_NODE_TYPE_VARIABLE,
			Name:          name,
			QualifiedName: qualifiedName,
			Properties:    map[string]string{"scope": "global"},
		})
		nodeIDs[edge.TargetID] = true
		if ir.Metrics != nil {
			ir.Metrics.TotalNodes++
			if ir.Metrics.NodesByType == nil {
				ir.Metrics.NodesByType = make(map[string]int64)
			}
			ir.Metrics.NodesByType["VARIABLE"]++
		}
	}

	var readsCount, writesCount int64

	for _, edge := range df.Edges {
		// Only emit edges where both source and target nodes exist in the IR.
		if !nodeIDs[edge.FunctionID] || !nodeIDs[edge.TargetID] {
			continue
		}

		edgeType := irv1.EdgeType_EDGE_TYPE_READS
		if edge.IsWrite {
			edgeType = irv1.EdgeType_EDGE_TYPE_WRITES
		}

		ir.Edges = append(ir.Edges, &irv1.Edge{
			SourceId: edge.FunctionID,
			TargetId: edge.TargetID,
			Type:     edgeType,
		})

		if edge.IsWrite {
			writesCount++
		} else {
			readsCount++
		}
	}

	if ir.Metrics != nil {
		ir.Metrics.TotalEdges += readsCount + writesCount
		if ir.Metrics.EdgesByType == nil {
			ir.Metrics.EdgesByType = make(map[string]int64)
		}
		ir.Metrics.EdgesByType["READS"] += readsCount
		ir.Metrics.EdgesByType["WRITES"] += writesCount
	}
}
