package golang

import (
	"fmt"
	"go/types"

	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/ssa"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// ConcurrencyEdge represents a go/defer relationship between functions.
type ConcurrencyEdge struct {
	CallerID string
	TargetID string
	IsGo     bool // true = LAUNCHES (go stmt), false = DEFERS (defer stmt)
}

// extractConcurrency scans SSA instructions for go and defer statements.
func extractConcurrency(prog *ssa.Program, pkgs []*packages.Package) []ConcurrencyEdge {
	pkgPaths := make(map[string]bool, len(pkgs))
	for _, pkg := range pkgs {
		pkgPaths[pkg.PkgPath] = true
	}

	type edgeKey struct {
		caller, target string
		isGo           bool
	}
	seen := make(map[edgeKey]bool)
	var edges []ConcurrencyEdge

	add := func(callerID, targetID string, isGo bool) {
		k := edgeKey{callerID, targetID, isGo}
		if seen[k] {
			return
		}
		seen[k] = true
		edges = append(edges, ConcurrencyEdge{
			CallerID: callerID,
			TargetID: targetID,
			IsGo:     isGo,
		})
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
				scanConcurrency(m, funcID, add)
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
						scanConcurrency(fn, funcID, add)
					}
				}
			}
		}
	}

	return edges
}

func scanConcurrency(fn *ssa.Function, funcID string, add func(string, string, bool)) {
	if fn == nil || len(fn.Blocks) == 0 {
		return
	}
	for _, block := range fn.Blocks {
		for _, instr := range block.Instrs {
			switch v := instr.(type) {
			case *ssa.Go:
				if targetID := resolveCallTarget(v.Call); targetID != "" {
					add(funcID, targetID, true)
				}
			case *ssa.Defer:
				if targetID := resolveCallTarget(v.Call); targetID != "" {
					add(funcID, targetID, false)
				}
			}
		}
	}
}

// resolveCallTarget extracts the target function ID from a CallCommon.
func resolveCallTarget(call ssa.CallCommon) string {
	callee := call.StaticCallee()
	if callee == nil {
		return ""
	}
	if callee.Pkg == nil || callee.Pkg.Pkg == nil {
		return ""
	}
	pkgPath := callee.Pkg.Pkg.Path()
	if callee.Signature.Recv() != nil {
		recv := baseTypeName(callee.Signature.Recv().Type().String())
		return fmt.Sprintf("method:%s.%s.%s", pkgPath, recv, callee.Name())
	}
	return fmt.Sprintf("func:%s.%s", pkgPath, callee.Name())
}

// appendConcurrencyToIR adds LAUNCHES and DEFERS edges to the IR result.
func appendConcurrencyToIR(ir *irv1.AnalysisResult, edges []ConcurrencyEdge) {
	if len(edges) == 0 {
		return
	}

	nodeIDs := make(map[string]bool, len(ir.Nodes))
	for _, n := range ir.Nodes {
		nodeIDs[n.Id] = true
	}

	var launchCount, deferCount int64

	for _, edge := range edges {
		if !nodeIDs[edge.CallerID] || !nodeIDs[edge.TargetID] {
			continue
		}

		edgeType := irv1.EdgeType_EDGE_TYPE_LAUNCHES
		if !edge.IsGo {
			edgeType = irv1.EdgeType_EDGE_TYPE_DEFERS
		}

		ir.Edges = append(ir.Edges, &irv1.Edge{
			SourceId: edge.CallerID,
			TargetId: edge.TargetID,
			Type:     edgeType,
		})

		if edge.IsGo {
			launchCount++
		} else {
			deferCount++
		}
	}

	if ir.Metrics != nil {
		ir.Metrics.TotalEdges += launchCount + deferCount
		if ir.Metrics.EdgesByType == nil {
			ir.Metrics.EdgesByType = make(map[string]int64)
		}
		ir.Metrics.EdgesByType["LAUNCHES"] += launchCount
		ir.Metrics.EdgesByType["DEFERS"] += deferCount
	}
}
