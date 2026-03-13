package golang

import (
	"fmt"
	"go/types"
	"strings"

	"golang.org/x/tools/go/packages"
	"golang.org/x/tools/go/ssa"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// CFGInfo contains the control flow graph for a single function.
type CFGInfo struct {
	FunctionID string
	Blocks     []BasicBlockInfo
	Edges      []CFGEdgeInfo
	Complexity int // cyclomatic complexity = edges - nodes + 2
}

// BasicBlockInfo represents a basic block in the CFG.
type BasicBlockInfo struct {
	Index   int
	Comment string // human-readable summary of the block
	IsEntry bool
	IsExit  bool
}

// CFGEdgeInfo represents an edge in the CFG.
type CFGEdgeInfo struct {
	FromBlock  int
	ToBlock    int
	BranchType CFGBranchType
}

// CFGBranchType represents the type of a CFG edge.
type CFGBranchType string

const (
	CFGBranchNext  CFGBranchType = "next"
	CFGBranchTrue  CFGBranchType = "true"
	CFGBranchFalse CFGBranchType = "false"
)

// ExtractCFG extracts the control flow graph from an SSA function.
func ExtractCFG(fn *ssa.Function, funcID string) *CFGInfo {
	if fn == nil || len(fn.Blocks) == 0 {
		return nil
	}

	cfg := &CFGInfo{
		FunctionID: funcID,
		Blocks:     make([]BasicBlockInfo, 0, len(fn.Blocks)),
		Edges:      make([]CFGEdgeInfo, 0),
	}

	for _, block := range fn.Blocks {
		isExit := len(block.Succs) == 0

		cfg.Blocks = append(cfg.Blocks, BasicBlockInfo{
			Index:   block.Index,
			Comment: blockComment(block),
			IsEntry: block.Index == 0,
			IsExit:  isExit,
		})

		lastInstr := block.Instrs[len(block.Instrs)-1]
		_, isIf := lastInstr.(*ssa.If)

		for i, succ := range block.Succs {
			edge := CFGEdgeInfo{
				FromBlock: block.Index,
				ToBlock:   succ.Index,
			}
			if isIf {
				if i == 0 {
					edge.BranchType = CFGBranchTrue
				} else {
					edge.BranchType = CFGBranchFalse
				}
			} else {
				edge.BranchType = CFGBranchNext
			}
			cfg.Edges = append(cfg.Edges, edge)
		}
	}

	cfg.Complexity = len(cfg.Edges) - len(cfg.Blocks) + 2
	if cfg.Complexity < 1 {
		cfg.Complexity = 1
	}

	return cfg
}

// blockComment produces a short human-readable summary of a basic block.
func blockComment(block *ssa.BasicBlock) string {
	if len(block.Instrs) == 0 {
		return "(empty)"
	}

	parts := make([]string, 0, 3)
	for _, instr := range block.Instrs {
		summary := instrSummary(instr)
		if summary != "" {
			parts = append(parts, summary)
			if len(parts) >= 3 {
				break
			}
		}
	}
	if len(parts) == 0 {
		return fmt.Sprintf("block %d", block.Index)
	}
	result := strings.Join(parts, "; ")
	if len(block.Instrs) > len(parts) {
		result += fmt.Sprintf(" (+%d)", len(block.Instrs)-len(parts))
	}
	return result
}

// instrSummary returns a short summary of an SSA instruction.
func instrSummary(instr ssa.Instruction) string {
	switch v := instr.(type) {
	case *ssa.If:
		return "if"
	case *ssa.Return:
		return "return"
	case *ssa.Call:
		callee := v.Call.StaticCallee()
		if callee != nil {
			return fmt.Sprintf("call %s", callee.Name())
		}
		return "call (dynamic)"
	case *ssa.Store:
		return "store"
	case *ssa.Jump:
		return ""
	case *ssa.Panic:
		return "panic"
	case *ssa.Go:
		return "go"
	case *ssa.Defer:
		return "defer"
	case *ssa.Send:
		return "send"
	case *ssa.Select:
		return "select"
	default:
		_ = v
		return ""
	}
}

// extractAllCFGs extracts CFGs for all functions in the analysed packages.
// It builds funcID keys consistent with ToIR()'s naming convention so that
// BasicBlock nodes can be linked to the right Function/Method node.
func extractAllCFGs(prog *ssa.Program, pkgs []*packages.Package, result *AnalysisResult) []*CFGInfo {
	var cfgs []*CFGInfo

	pkgPaths := make(map[string]bool, len(pkgs))
	for _, pkg := range pkgs {
		pkgPaths[pkg.PkgPath] = true
	}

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
				if cfg := ExtractCFG(m, funcID); cfg != nil {
					cfgs = append(cfgs, cfg)
				}
			case *ssa.Type:
				// Methods of named types (value + pointer receivers)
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
						if cfg := ExtractCFG(fn, funcID); cfg != nil {
							cfgs = append(cfgs, cfg)
						}
					}
				}
			}
		}
	}

	return cfgs
}

// appendCFGToIR converts CFGInfo slices into IR nodes and edges and appends them
// to the AnalysisResult.
func appendCFGToIR(ir *irv1.AnalysisResult, cfgs []*CFGInfo) {
	if len(cfgs) == 0 {
		return
	}

	// Track existing IDs to avoid duplicates from pointer/non-pointer method sets.
	seen := make(map[string]bool)

	var bbNodes int64
	var cfgEdges int64

	for _, cfg := range cfgs {
		if seen[cfg.FunctionID] {
			continue
		}
		seen[cfg.FunctionID] = true

		// Store complexity as a property on the function node (if it exists).
		// We add it as properties on the first BasicBlock (entry) for query convenience.
		for _, block := range cfg.Blocks {
			bbID := fmt.Sprintf("bb:%s:%d", cfg.FunctionID, block.Index)
			props := map[string]string{
				"comment":     block.Comment,
				"is_entry":    fmt.Sprintf("%t", block.IsEntry),
				"is_exit":     fmt.Sprintf("%t", block.IsExit),
				"function_id": cfg.FunctionID,
			}
			if block.IsEntry {
				props["complexity"] = fmt.Sprintf("%d", cfg.Complexity)
			}

			ir.Nodes = append(ir.Nodes, &irv1.Node{
				Id:            bbID,
				Type:          irv1.NodeType_NODE_TYPE_BASIC_BLOCK,
				Name:          fmt.Sprintf("BB%d", block.Index),
				QualifiedName: bbID,
				Properties:    props,
			})
			bbNodes++

			// Link function → entry block via CONTAINS.
			if block.IsEntry {
				ir.Edges = append(ir.Edges, &irv1.Edge{
					SourceId: cfg.FunctionID,
					TargetId: bbID,
					Type:     irv1.EdgeType_EDGE_TYPE_CONTAINS,
				})
				cfgEdges++
			}
		}

		for _, edge := range cfg.Edges {
			fromID := fmt.Sprintf("bb:%s:%d", cfg.FunctionID, edge.FromBlock)
			toID := fmt.Sprintf("bb:%s:%d", cfg.FunctionID, edge.ToBlock)

			var edgeType irv1.EdgeType
			switch edge.BranchType {
			case CFGBranchTrue:
				edgeType = irv1.EdgeType_EDGE_TYPE_CFG_TRUE_BRANCH
			case CFGBranchFalse:
				edgeType = irv1.EdgeType_EDGE_TYPE_CFG_FALSE_BRANCH
			default:
				edgeType = irv1.EdgeType_EDGE_TYPE_CFG_NEXT
			}

			ir.Edges = append(ir.Edges, &irv1.Edge{
				SourceId: fromID,
				TargetId: toID,
				Type:     edgeType,
			})
			cfgEdges++
		}
	}

	if ir.Metrics != nil {
		ir.Metrics.TotalNodes += bbNodes
		ir.Metrics.TotalEdges += cfgEdges
		if ir.Metrics.NodesByType == nil {
			ir.Metrics.NodesByType = make(map[string]int64)
		}
		ir.Metrics.NodesByType["BASIC_BLOCK"] = bbNodes
		if ir.Metrics.EdgesByType == nil {
			ir.Metrics.EdgesByType = make(map[string]int64)
		}
		ir.Metrics.EdgesByType["CFG_NEXT"] += cfgEdges
	}
}
