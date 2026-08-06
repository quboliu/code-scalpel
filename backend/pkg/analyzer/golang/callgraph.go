package golang

import (
	"golang.org/x/tools/go/callgraph"
	"golang.org/x/tools/go/callgraph/cha"
	"golang.org/x/tools/go/callgraph/rta"
	"golang.org/x/tools/go/callgraph/static"
	"golang.org/x/tools/go/callgraph/vta"
	"golang.org/x/tools/go/ssa"
	"golang.org/x/tools/go/ssa/ssautil"
)

// CallGraphAlgorithm represents different call graph construction algorithms
type CallGraphAlgorithm string

const (
	AlgorithmCHA    CallGraphAlgorithm = "cha"    // Class Hierarchy Analysis
	AlgorithmRTA    CallGraphAlgorithm = "rta"    // Rapid Type Analysis
	AlgorithmStatic CallGraphAlgorithm = "static" // Static call graph
	AlgorithmVTA    CallGraphAlgorithm = "vta"    // Variable Type Analysis (highest precision)
)

// BuildCallGraph constructs a call graph using the specified algorithm
func BuildCallGraph(prog *ssa.Program, algo CallGraphAlgorithm) (*callgraph.Graph, error) {
	var cg *callgraph.Graph

	switch algo {
	case AlgorithmCHA:
		cg = cha.CallGraph(prog)
	case AlgorithmRTA:
		// RTA requires main packages
		mains := findMainPackages(prog)
		result := rta.Analyze(mains, true)
		cg = result.CallGraph
	case AlgorithmStatic:
		cg = static.CallGraph(prog)
	case AlgorithmVTA:
		// VTA refines an initial CHA call graph using variable type analysis
		// for highest precision among static call graph algorithms.
		initial := cha.CallGraph(prog)
		allFuncs := ssautil.AllFunctions(prog)
		cg = vta.CallGraph(allFuncs, initial)
	default:
		// Default to CHA
		cg = cha.CallGraph(prog)
	}

	return cg, nil
}

// findMainPackages returns all main packages in the program
func findMainPackages(prog *ssa.Program) []*ssa.Function {
	var mains []*ssa.Function
	for _, pkg := range prog.AllPackages() {
		if pkg.Pkg.Name() == "main" {
			if main := pkg.Func("main"); main != nil {
				mains = append(mains, main)
			}
		}
	}
	// If no main package found, use all package init functions
	if len(mains) == 0 {
		for _, pkg := range prog.AllPackages() {
			if init := pkg.Func("init"); init != nil {
				mains = append(mains, init)
			}
		}
	}
	return mains
}
