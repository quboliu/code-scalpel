package memstore

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// AnalysisFake is a scriptable in-memory query.AnalysisReader for route tests.
type AnalysisFake struct {
	ListPackagesFunc         func(context.Context, string, string) ([]neo4jclient.PackageSummary, error)
	ListPackageContentsFunc  func(context.Context, string, string, string) ([]neo4jclient.EntitySummary, error)
	GetEntityDetailFunc      func(context.Context, string, string) (*neo4jclient.EntityDetail, error)
	GetFileDeclarationsFunc  func(context.Context, string, string) ([]neo4jclient.EntitySummary, error)
	GetPackageImportsFunc    func(context.Context, string, string, string) (*neo4jclient.ImportRelations, error)
	GetTransitiveDepsFunc    func(context.Context, string, string, int) ([]neo4jclient.CallerInfo, error)
	DetectCircularDepsFunc   func(context.Context, string) ([][]string, error)
	GetCallersFunc           func(context.Context, string, string, int) ([]neo4jclient.CallerInfo, error)
	GetCalleesFunc           func(context.Context, string, string, int) ([]neo4jclient.CallerInfo, error)
	GetCallPathFunc          func(context.Context, string, string, string, int) (*neo4jclient.CallPath, error)
	GetCallHotspotsFunc      func(context.Context, string, int) ([]neo4jclient.HotspotEntry, error)
	AnalyzeImpactFunc        func(context.Context, string, string, int) (*neo4jclient.ImpactReport, error)
	GetImplementationsFunc   func(context.Context, string, string) ([]neo4jclient.ImplementorInfo, error)
	GetInterfacesOfFunc      func(context.Context, string, string) ([]neo4jclient.InterfaceInfo, error)
	GetFieldAccessFunc       func(context.Context, string, string) (*neo4jclient.FieldAccessInfo, error)
	DetectWriteConflictsFunc func(context.Context, string) ([]neo4jclient.WriteConflict, error)
	GetComplexityReportFunc  func(context.Context, string, int, int) ([]neo4jclient.HotspotEntry, error)
	DetectDeadCodeFunc       func(context.Context, string, []string) ([]neo4jclient.EntitySummary, error)
	GetCouplingReportFunc    func(context.Context, string) ([]neo4jclient.CouplingInfo, error)
	GetGoroutineLaunchesFunc func(context.Context, string) ([]neo4jclient.GoroutineLaunch, error)
	ListSnapshotsFunc        func(context.Context, string) ([]neo4jclient.Snapshot, error)
	GetSnapshotDiffFunc      func(context.Context, string, time.Time, time.Time) (*neo4jclient.SnapshotDiff, error)
}

var _ query.AnalysisReader = (*AnalysisFake)(nil)

func (f *AnalysisFake) ListPackages(ctx context.Context, projectID, filter string) ([]neo4jclient.PackageSummary, error) {
	if f != nil && f.ListPackagesFunc != nil {
		return f.ListPackagesFunc(ctx, projectID, filter)
	}
	return nil, nil
}

func (f *AnalysisFake) ListPackageContents(ctx context.Context, projectID, packagePath, kind string) ([]neo4jclient.EntitySummary, error) {
	if f != nil && f.ListPackageContentsFunc != nil {
		return f.ListPackageContentsFunc(ctx, projectID, packagePath, kind)
	}
	return nil, nil
}

func (f *AnalysisFake) GetEntityDetail(ctx context.Context, projectID, entityID string) (*neo4jclient.EntityDetail, error) {
	if f != nil && f.GetEntityDetailFunc != nil {
		return f.GetEntityDetailFunc(ctx, projectID, entityID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetFileDeclarations(ctx context.Context, projectID, filePath string) ([]neo4jclient.EntitySummary, error) {
	if f != nil && f.GetFileDeclarationsFunc != nil {
		return f.GetFileDeclarationsFunc(ctx, projectID, filePath)
	}
	return nil, nil
}

func (f *AnalysisFake) GetPackageImports(ctx context.Context, projectID, pkgPath, direction string) (*neo4jclient.ImportRelations, error) {
	if f != nil && f.GetPackageImportsFunc != nil {
		return f.GetPackageImportsFunc(ctx, projectID, pkgPath, direction)
	}
	return nil, nil
}

func (f *AnalysisFake) GetTransitiveDeps(ctx context.Context, projectID, pkgPath string, maxDepth int) ([]neo4jclient.CallerInfo, error) {
	if f != nil && f.GetTransitiveDepsFunc != nil {
		return f.GetTransitiveDepsFunc(ctx, projectID, pkgPath, maxDepth)
	}
	return nil, nil
}

func (f *AnalysisFake) DetectCircularDeps(ctx context.Context, projectID string) ([][]string, error) {
	if f != nil && f.DetectCircularDepsFunc != nil {
		return f.DetectCircularDepsFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetCallers(ctx context.Context, projectID, functionID string, maxDepth int) ([]neo4jclient.CallerInfo, error) {
	if f != nil && f.GetCallersFunc != nil {
		return f.GetCallersFunc(ctx, projectID, functionID, maxDepth)
	}
	return nil, nil
}

func (f *AnalysisFake) GetCallees(ctx context.Context, projectID, functionID string, maxDepth int) ([]neo4jclient.CallerInfo, error) {
	if f != nil && f.GetCalleesFunc != nil {
		return f.GetCalleesFunc(ctx, projectID, functionID, maxDepth)
	}
	return nil, nil
}

func (f *AnalysisFake) GetCallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*neo4jclient.CallPath, error) {
	if f != nil && f.GetCallPathFunc != nil {
		return f.GetCallPathFunc(ctx, projectID, fromID, toID, maxDepth)
	}
	return nil, nil
}

func (f *AnalysisFake) GetCallHotspots(ctx context.Context, projectID string, limit int) ([]neo4jclient.HotspotEntry, error) {
	if f != nil && f.GetCallHotspotsFunc != nil {
		return f.GetCallHotspotsFunc(ctx, projectID, limit)
	}
	return nil, nil
}

func (f *AnalysisFake) AnalyzeImpact(ctx context.Context, projectID, entityID string, maxDepth int) (*neo4jclient.ImpactReport, error) {
	if f != nil && f.AnalyzeImpactFunc != nil {
		return f.AnalyzeImpactFunc(ctx, projectID, entityID, maxDepth)
	}
	return nil, nil
}

func (f *AnalysisFake) GetImplementations(ctx context.Context, projectID, interfaceID string) ([]neo4jclient.ImplementorInfo, error) {
	if f != nil && f.GetImplementationsFunc != nil {
		return f.GetImplementationsFunc(ctx, projectID, interfaceID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetInterfacesOf(ctx context.Context, projectID, typeID string) ([]neo4jclient.InterfaceInfo, error) {
	if f != nil && f.GetInterfacesOfFunc != nil {
		return f.GetInterfacesOfFunc(ctx, projectID, typeID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetFieldAccess(ctx context.Context, projectID, fieldID string) (*neo4jclient.FieldAccessInfo, error) {
	if f != nil && f.GetFieldAccessFunc != nil {
		return f.GetFieldAccessFunc(ctx, projectID, fieldID)
	}
	return nil, nil
}

func (f *AnalysisFake) DetectWriteConflicts(ctx context.Context, projectID string) ([]neo4jclient.WriteConflict, error) {
	if f != nil && f.DetectWriteConflictsFunc != nil {
		return f.DetectWriteConflictsFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]neo4jclient.HotspotEntry, error) {
	if f != nil && f.GetComplexityReportFunc != nil {
		return f.GetComplexityReportFunc(ctx, projectID, minComplexity, limit)
	}
	return nil, nil
}

func (f *AnalysisFake) DetectDeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]neo4jclient.EntitySummary, error) {
	if f != nil && f.DetectDeadCodeFunc != nil {
		return f.DetectDeadCodeFunc(ctx, projectID, excludePatterns)
	}
	return nil, nil
}

func (f *AnalysisFake) GetCouplingReport(ctx context.Context, projectID string) ([]neo4jclient.CouplingInfo, error) {
	if f != nil && f.GetCouplingReportFunc != nil {
		return f.GetCouplingReportFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetGoroutineLaunches(ctx context.Context, projectID string) ([]neo4jclient.GoroutineLaunch, error) {
	if f != nil && f.GetGoroutineLaunchesFunc != nil {
		return f.GetGoroutineLaunchesFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
	if f != nil && f.ListSnapshotsFunc != nil {
		return f.ListSnapshotsFunc(ctx, projectID)
	}
	return nil, nil
}

func (f *AnalysisFake) GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
	if f != nil && f.GetSnapshotDiffFunc != nil {
		return f.GetSnapshotDiffFunc(ctx, projectID, oldTime, newTime)
	}
	return nil, nil
}
