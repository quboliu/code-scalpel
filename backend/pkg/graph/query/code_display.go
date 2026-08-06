package query

import (
	"context"
	"fmt"
)

const (
	defaultCodeMaxSymbolsTotal      = 10000
	defaultCodeMaxSymbolsPerPackage = 128
	defaultCodeMinSymbolsPerPackage = 20
	codeDisplayPolicyVersion        = "code-projection-v1"
)

// CodeDisplayBudget is the sampling budget used by Cards native CodeGraph.
type CodeDisplayBudget struct {
	MaxSymbolsTotal      int
	MaxSymbolsPerPackage int
	MinSymbolsPerPackage int
	PolicyVersion        string
}

func DefaultCodeDisplayBudget() CodeDisplayBudget {
	return CodeDisplayBudget{
		MaxSymbolsTotal:      defaultCodeMaxSymbolsTotal,
		MaxSymbolsPerPackage: defaultCodeMaxSymbolsPerPackage,
		MinSymbolsPerPackage: defaultCodeMinSymbolsPerPackage,
		PolicyVersion:        codeDisplayPolicyVersion,
	}
}

func (b CodeDisplayBudget) Signature() string {
	return fmt.Sprintf("%d-%d-%d-%s", b.MaxSymbolsTotal, b.MaxSymbolsPerPackage, b.MinSymbolsPerPackage, b.PolicyVersion)
}

type CodePackageDependency struct {
	SourceID string
	TargetID string
	Count    int
}

type CodeProjectionCount struct {
	Available int
	Returned  int
}

// CodeDisplayProjection is the Cards native CodeGraph projection read model.
type CodeDisplayProjection struct {
	Nodes           []GraphNode
	RelationEdges   []GraphEdge
	PackageImports  []CodePackageDependency
	SymbolPackage   map[string]string
	SymbolFile      map[string]string
	FilePackage     map[string]string
	DisplayDegree   map[string]int
	SelectionReason map[string]string
	Budget          CodeDisplayBudget
	Truncated       bool
	RoleTotals      map[string]CodeProjectionCount
	EdgeTotals      map[string]CodeProjectionCount
	ImportAvailable int
}

// CodeDisplayReader is the Cards native CodeGraph projection seam.
type CodeDisplayReader interface {
	ReadCodeDisplayProjection(ctx context.Context, projectID string, budget CodeDisplayBudget) (*CodeDisplayProjection, error)
}
