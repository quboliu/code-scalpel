package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type TransitiveDepsCall struct {
	ProjectID   string
	PackagePath string
	MaxDepth    int
}

type PackageImportsCall struct {
	ProjectID   string
	PackagePath string
	Direction   string
}

type CircularDepsCall struct {
	ProjectID string
}

type CouplingReportCall struct {
	ProjectID string
}

// DependencyFake is a scriptable in-memory query.DependencyReader for tool tests.
type DependencyFake struct {
	PackageImportsFunc  func(context.Context, string, string, string) (*query.ImportRelations, error)
	TransitiveDepsFunc  func(context.Context, string, string, int) ([]query.DependencyInfo, error)
	CircularDepsFunc    func(context.Context, string) ([][]string, error)
	CouplingReportFunc  func(context.Context, string) ([]query.CouplingInfo, error)
	PackageImportsCalls []PackageImportsCall
	TransitiveDepsCalls []TransitiveDepsCall
	CircularDepsCalls   []CircularDepsCall
	CouplingReportCalls []CouplingReportCall
}

var _ query.DependencyReader = (*DependencyFake)(nil)

func (f *DependencyFake) PackageImports(ctx context.Context, projectID, packagePath, direction string) (*query.ImportRelations, error) {
	if f != nil {
		f.PackageImportsCalls = append(f.PackageImportsCalls, PackageImportsCall{
			ProjectID: projectID, PackagePath: packagePath, Direction: direction,
		})
		if f.PackageImportsFunc != nil {
			return f.PackageImportsFunc(ctx, projectID, packagePath, direction)
		}
	}
	return nil, nil
}

func (f *DependencyFake) TransitiveDeps(ctx context.Context, projectID, packagePath string, maxDepth int) ([]query.DependencyInfo, error) {
	if f != nil {
		f.TransitiveDepsCalls = append(f.TransitiveDepsCalls, TransitiveDepsCall{
			ProjectID: projectID, PackagePath: packagePath, MaxDepth: maxDepth,
		})
		if f.TransitiveDepsFunc != nil {
			return f.TransitiveDepsFunc(ctx, projectID, packagePath, maxDepth)
		}
	}
	return nil, nil
}

func (f *DependencyFake) CircularDeps(ctx context.Context, projectID string) ([][]string, error) {
	if f != nil {
		f.CircularDepsCalls = append(f.CircularDepsCalls, CircularDepsCall{ProjectID: projectID})
		if f.CircularDepsFunc != nil {
			return f.CircularDepsFunc(ctx, projectID)
		}
	}
	return nil, nil
}

func (f *DependencyFake) CouplingReport(ctx context.Context, projectID string) ([]query.CouplingInfo, error) {
	if f != nil {
		f.CouplingReportCalls = append(f.CouplingReportCalls, CouplingReportCall{ProjectID: projectID})
		if f.CouplingReportFunc != nil {
			return f.CouplingReportFunc(ctx, projectID)
		}
	}
	return nil, nil
}
