package golang

import (
	"fmt"
	"go/token"
	"go/types"

	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/ssa"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// SSAEdgeInfo represents an edge extracted from SSA instructions that is not
// covered by callgraph or dataflow (captures, channels, type assertions).
type SSAEdgeInfo struct {
	SourceID string
	TargetID string
	EdgeType irv1.EdgeType
}

// extractSSAEdges scans all SSA functions for closure captures, channel
// send/receive, and type assertions.
func extractSSAEdges(prog *ssa.Program, pkgs []*packages.Package) []SSAEdgeInfo {
	pkgPaths := make(map[string]bool, len(pkgs))
	for _, pkg := range pkgs {
		pkgPaths[pkg.PkgPath] = true
	}

	type edgeKey struct {
		src, tgt string
		et       irv1.EdgeType
	}
	seen := make(map[edgeKey]bool)
	var edges []SSAEdgeInfo

	add := func(src, tgt string, et irv1.EdgeType) {
		k := edgeKey{src, tgt, et}
		if seen[k] {
			return
		}
		seen[k] = true
		edges = append(edges, SSAEdgeInfo{SourceID: src, TargetID: tgt, EdgeType: et})
	}

	for _, pkg := range prog.AllPackages() {
		if pkg.Pkg == nil || !pkgPaths[pkg.Pkg.Path()] {
			continue
		}
		pkgPath := pkg.Pkg.Path()

		for _, member := range pkg.Members {
			switch m := member.(type) {
			case *ssa.Function:
				funcID := fmt.Sprintf("func:%s.%s", pkgPath, m.Name())
				scanSSAEdges(m, funcID, pkgPath, add)
			case *ssa.Type:
				named := m.Object().Type()
				for _, t := range []types.Type{named, types.NewPointer(named)} {
					mset := prog.MethodSets.MethodSet(t)
					for i := 0; i < mset.Len(); i++ {
						fn := prog.MethodValue(mset.At(i))
						if fn == nil || fn.Blocks == nil {
							continue
						}
						recv := baseTypeName(mset.At(i).Recv().String())
						funcID := fmt.Sprintf("method:%s.%s.%s", pkgPath, recv, fn.Name())
						scanSSAEdges(fn, funcID, pkgPath, add)
					}
				}
			}
		}
	}

	return edges
}

func scanSSAEdges(fn *ssa.Function, funcID, pkgPath string, add func(string, string, irv1.EdgeType)) {
	if fn == nil || len(fn.Blocks) == 0 {
		return
	}

	// Closure captures (FreeVars)
	for _, fv := range fn.FreeVars {
		if fv.Parent() != nil && fv.Parent().Pkg != nil && fv.Parent().Pkg.Pkg != nil {
			// Captured variable — link to global if resolvable
			if g, ok := fv.Type().(*types.Pointer); ok {
				_ = g // FreeVar type info doesn't directly give us the global ID
			}
		}
		// For closures, the captured variable name is the FreeVar name.
		// We can try to resolve it as a package-level variable.
		varID := fmt.Sprintf("var:%s.%s", pkgPath, fv.Name())
		add(funcID, varID, irv1.EdgeType_EDGE_TYPE_CAPTURES)
	}

	for _, block := range fn.Blocks {
		for _, instr := range block.Instrs {
			switch v := instr.(type) {
			case *ssa.Send:
				// Channel send — link function to channel variable if global
				if g, ok := v.Chan.(*ssa.Global); ok {
					varID := resolveGlobalID(g)
					if varID != "" {
						add(funcID, varID, irv1.EdgeType_EDGE_TYPE_SENDS_TO)
					}
				}

			case *ssa.UnOp:
				// Channel receive (<-chan)
				if v.Op == token.ARROW {
					if g, ok := v.X.(*ssa.Global); ok {
						varID := resolveGlobalID(g)
						if varID != "" {
							add(funcID, varID, irv1.EdgeType_EDGE_TYPE_RECEIVES_FROM)
						}
					}
				}

			case *ssa.TypeAssert:
				// Type assertion — link function to asserted type
				asserted := v.AssertedType
				if named, ok := asserted.(*types.Named); ok {
					obj := named.Obj()
					if obj != nil && obj.Pkg() != nil {
						typePkg := obj.Pkg().Path()
						prefix := "struct"
						if _, isIface := named.Underlying().(*types.Interface); isIface {
							prefix = "interface"
						} else if _, isSt := named.Underlying().(*types.Struct); !isSt {
							prefix = "type"
						}
						typeID := fmt.Sprintf("%s:%s.%s", prefix, typePkg, obj.Name())
						add(funcID, typeID, irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS)
					}
				}

			case *ssa.Select:
				// Select statement — link function to channel variables in each state
				for _, state := range v.States {
					if g, ok := state.Chan.(*ssa.Global); ok {
						varID := resolveGlobalID(g)
						if varID != "" {
							add(funcID, varID, irv1.EdgeType_EDGE_TYPE_SELECTS)
						}
					}
				}
			}
		}
	}
}

// appendSSAEdgesToIR adds the extracted SSA edges to the IR result.
func appendSSAEdgesToIR(ir *irv1.AnalysisResult, edges []SSAEdgeInfo) {
	if len(edges) == 0 {
		return
	}

	nodeIDs := make(map[string]bool, len(ir.Nodes))
	for _, n := range ir.Nodes {
		nodeIDs[n.Id] = true
	}

	counts := make(map[string]int64)

	for _, edge := range edges {
		if !nodeIDs[edge.SourceID] || !nodeIDs[edge.TargetID] {
			continue
		}
		ir.Edges = append(ir.Edges, &irv1.Edge{
			SourceId: edge.SourceID,
			TargetId: edge.TargetID,
			Type:     edge.EdgeType,
		})
		counts[edge.EdgeType.String()]++
	}

	if ir.Metrics != nil {
		for k, v := range counts {
			ir.Metrics.TotalEdges += v
			if ir.Metrics.EdgesByType == nil {
				ir.Metrics.EdgesByType = make(map[string]int64)
			}
			ir.Metrics.EdgesByType[k] += v
		}
	}
}
