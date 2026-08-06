package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type ListPackagesCall struct {
	ProjectID string
	Filter    string
}

type ListPackageContentsCall struct {
	ProjectID   string
	PackagePath string
	Kind        string
}

type EntityDetailCall struct {
	ProjectID string
	EntityID  string
}

type FileDeclarationsCall struct {
	ProjectID string
	FilePath  string
}

// NavigationFake is a scriptable in-memory query.NavigationReader for tool tests.
type NavigationFake struct {
	ListPackagesFunc         func(context.Context, string, string) ([]query.PackageSummary, error)
	ListPackageContentsFunc  func(context.Context, string, string, string) ([]query.EntitySummary, error)
	EntityDetailFunc         func(context.Context, string, string) (*query.EntityDetail, error)
	FileDeclarationsFunc     func(context.Context, string, string) ([]query.EntitySummary, error)
	ListPackagesCalls        []ListPackagesCall
	ListPackageContentsCalls []ListPackageContentsCall
	EntityDetailCalls        []EntityDetailCall
	FileDeclarationsCalls    []FileDeclarationsCall
}

var _ query.NavigationReader = (*NavigationFake)(nil)

func (f *NavigationFake) ListPackages(ctx context.Context, projectID, filter string) ([]query.PackageSummary, error) {
	if f != nil {
		f.ListPackagesCalls = append(f.ListPackagesCalls, ListPackagesCall{ProjectID: projectID, Filter: filter})
		if f.ListPackagesFunc != nil {
			return f.ListPackagesFunc(ctx, projectID, filter)
		}
	}
	return nil, nil
}

func (f *NavigationFake) ListPackageContents(ctx context.Context, projectID, packagePath, kind string) ([]query.EntitySummary, error) {
	if f != nil {
		f.ListPackageContentsCalls = append(f.ListPackageContentsCalls, ListPackageContentsCall{
			ProjectID: projectID, PackagePath: packagePath, Kind: kind,
		})
		if f.ListPackageContentsFunc != nil {
			return f.ListPackageContentsFunc(ctx, projectID, packagePath, kind)
		}
	}
	return nil, nil
}

func (f *NavigationFake) EntityDetail(ctx context.Context, projectID, entityID string) (*query.EntityDetail, error) {
	if f != nil {
		f.EntityDetailCalls = append(f.EntityDetailCalls, EntityDetailCall{ProjectID: projectID, EntityID: entityID})
		if f.EntityDetailFunc != nil {
			return f.EntityDetailFunc(ctx, projectID, entityID)
		}
	}
	return nil, nil
}

func (f *NavigationFake) FileDeclarations(ctx context.Context, projectID, filePath string) ([]query.EntitySummary, error) {
	if f != nil {
		f.FileDeclarationsCalls = append(f.FileDeclarationsCalls, FileDeclarationsCall{ProjectID: projectID, FilePath: filePath})
		if f.FileDeclarationsFunc != nil {
			return f.FileDeclarationsFunc(ctx, projectID, filePath)
		}
	}
	return nil, nil
}
