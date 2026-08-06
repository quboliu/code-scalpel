package query

import "context"

// DependencyInfo describes one package dependency reached from a root package.
type DependencyInfo struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	File      string `json:"file,omitempty"`
	StartLine int    `json:"start_line,omitempty"`
	Depth     int    `json:"depth"`
}

// ImportRelations describes direct package import relationships.
type ImportRelations struct {
	Imports    []ImportEntry `json:"imports"`
	ImportedBy []ImportEntry `json:"imported_by"`
}

// ImportEntry is one package import relationship.
type ImportEntry struct {
	Path  string `json:"path"`
	Alias string `json:"alias,omitempty"`
}

// CouplingInfo describes package-level coupling metrics.
type CouplingInfo struct {
	PackagePath      string  `json:"package_path"`
	AfferentCoupling int     `json:"afferent_coupling"`
	EfferentCoupling int     `json:"efferent_coupling"`
	Instability      float64 `json:"instability"`
}

// DependencyReader is the package-dependency graph seam used by Agent tools.
type DependencyReader interface {
	PackageImports(ctx context.Context, projectID, packagePath, direction string) (*ImportRelations, error)
	TransitiveDeps(ctx context.Context, projectID, packagePath string, maxDepth int) ([]DependencyInfo, error)
	CircularDeps(ctx context.Context, projectID string) ([][]string, error)
	CouplingReport(ctx context.Context, projectID string) ([]CouplingInfo, error)
}
