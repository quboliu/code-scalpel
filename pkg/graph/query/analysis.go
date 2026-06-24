package query

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// AnalysisReader provides the legacy /graph/analysis/* read queries.
type AnalysisReader interface {
	ListPackages(ctx context.Context, projectID, filter string) ([]neo4jclient.PackageSummary, error)
	ListPackageContents(ctx context.Context, projectID, packagePath, kind string) ([]neo4jclient.EntitySummary, error)
	GetEntityDetail(ctx context.Context, projectID, entityID string) (*neo4jclient.EntityDetail, error)
	GetFileDeclarations(ctx context.Context, projectID, filePath string) ([]neo4jclient.EntitySummary, error)
	GetPackageImports(ctx context.Context, projectID, pkgPath, direction string) (*neo4jclient.ImportRelations, error)
	GetTransitiveDeps(ctx context.Context, projectID, pkgPath string, maxDepth int) ([]neo4jclient.CallerInfo, error)
	DetectCircularDeps(ctx context.Context, projectID string) ([][]string, error)
	GetCallers(ctx context.Context, projectID, functionID string, maxDepth int) ([]neo4jclient.CallerInfo, error)
	GetCallees(ctx context.Context, projectID, functionID string, maxDepth int) ([]neo4jclient.CallerInfo, error)
	GetCallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*neo4jclient.CallPath, error)
	GetCallHotspots(ctx context.Context, projectID string, limit int) ([]neo4jclient.HotspotEntry, error)
	AnalyzeImpact(ctx context.Context, projectID, entityID string, maxDepth int) (*neo4jclient.ImpactReport, error)
	GetImplementations(ctx context.Context, projectID, interfaceID string) ([]neo4jclient.ImplementorInfo, error)
	GetInterfacesOf(ctx context.Context, projectID, typeID string) ([]neo4jclient.InterfaceInfo, error)
	GetFieldAccess(ctx context.Context, projectID, fieldID string) (*neo4jclient.FieldAccessInfo, error)
	DetectWriteConflicts(ctx context.Context, projectID string) ([]neo4jclient.WriteConflict, error)
	GetComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]neo4jclient.HotspotEntry, error)
	DetectDeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]neo4jclient.EntitySummary, error)
	GetCouplingReport(ctx context.Context, projectID string) ([]neo4jclient.CouplingInfo, error)
	GetGoroutineLaunches(ctx context.Context, projectID string) ([]neo4jclient.GoroutineLaunch, error)
	ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error)
	GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error)
}
