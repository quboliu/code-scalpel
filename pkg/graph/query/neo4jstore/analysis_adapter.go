package neo4jstore

import (
	"context"
	"time"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// AnalysisAdapter satisfies query.AnalysisReader against Neo4j.
type AnalysisAdapter struct {
	client *neo4jclient.Client
}

func NewAnalysisAdapter(client *neo4jclient.Client) *AnalysisAdapter {
	return &AnalysisAdapter{client: client}
}

var _ query.AnalysisReader = (*AnalysisAdapter)(nil)

func (a *AnalysisAdapter) ListPackages(ctx context.Context, projectID, filter string) ([]neo4jclient.PackageSummary, error) {
	return a.client.ListPackages(ctx, projectID, filter)
}

func (a *AnalysisAdapter) ListPackageContents(ctx context.Context, projectID, packagePath, kind string) ([]neo4jclient.EntitySummary, error) {
	return a.client.ListPackageContents(ctx, projectID, packagePath, kind)
}

func (a *AnalysisAdapter) GetEntityDetail(ctx context.Context, projectID, entityID string) (*neo4jclient.EntityDetail, error) {
	return a.client.GetEntityDetail(ctx, projectID, entityID)
}

func (a *AnalysisAdapter) GetFileDeclarations(ctx context.Context, projectID, filePath string) ([]neo4jclient.EntitySummary, error) {
	return a.client.GetFileDeclarations(ctx, projectID, filePath)
}

func (a *AnalysisAdapter) GetPackageImports(ctx context.Context, projectID, pkgPath, direction string) (*neo4jclient.ImportRelations, error) {
	return a.client.GetPackageImports(ctx, projectID, pkgPath, direction)
}

func (a *AnalysisAdapter) GetTransitiveDeps(ctx context.Context, projectID, pkgPath string, maxDepth int) ([]neo4jclient.CallerInfo, error) {
	return a.client.GetTransitiveDeps(ctx, projectID, pkgPath, maxDepth)
}

func (a *AnalysisAdapter) DetectCircularDeps(ctx context.Context, projectID string) ([][]string, error) {
	return a.client.DetectCircularDeps(ctx, projectID)
}

func (a *AnalysisAdapter) GetCallers(ctx context.Context, projectID, functionID string, maxDepth int) ([]neo4jclient.CallerInfo, error) {
	return a.client.GetCallers(ctx, projectID, functionID, maxDepth)
}

func (a *AnalysisAdapter) GetCallees(ctx context.Context, projectID, functionID string, maxDepth int) ([]neo4jclient.CallerInfo, error) {
	return a.client.GetCallees(ctx, projectID, functionID, maxDepth)
}

func (a *AnalysisAdapter) GetCallPath(ctx context.Context, projectID, fromID, toID string, maxDepth int) (*neo4jclient.CallPath, error) {
	return a.client.GetCallPath(ctx, projectID, fromID, toID, maxDepth)
}

func (a *AnalysisAdapter) GetCallHotspots(ctx context.Context, projectID string, limit int) ([]neo4jclient.HotspotEntry, error) {
	return a.client.GetCallHotspots(ctx, projectID, limit)
}

func (a *AnalysisAdapter) AnalyzeImpact(ctx context.Context, projectID, entityID string, maxDepth int) (*neo4jclient.ImpactReport, error) {
	return a.client.AnalyzeImpact(ctx, projectID, entityID, maxDepth)
}

func (a *AnalysisAdapter) GetImplementations(ctx context.Context, projectID, interfaceID string) ([]neo4jclient.ImplementorInfo, error) {
	return a.client.GetImplementations(ctx, projectID, interfaceID)
}

func (a *AnalysisAdapter) GetInterfacesOf(ctx context.Context, projectID, typeID string) ([]neo4jclient.InterfaceInfo, error) {
	return a.client.GetInterfacesOf(ctx, projectID, typeID)
}

func (a *AnalysisAdapter) GetFieldAccess(ctx context.Context, projectID, fieldID string) (*neo4jclient.FieldAccessInfo, error) {
	return a.client.GetFieldAccess(ctx, projectID, fieldID)
}

func (a *AnalysisAdapter) DetectWriteConflicts(ctx context.Context, projectID string) ([]neo4jclient.WriteConflict, error) {
	return a.client.DetectWriteConflicts(ctx, projectID)
}

func (a *AnalysisAdapter) GetComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]neo4jclient.HotspotEntry, error) {
	return a.client.GetComplexityReport(ctx, projectID, minComplexity, limit)
}

func (a *AnalysisAdapter) DetectDeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]neo4jclient.EntitySummary, error) {
	return a.client.DetectDeadCode(ctx, projectID, excludePatterns)
}

func (a *AnalysisAdapter) GetCouplingReport(ctx context.Context, projectID string) ([]neo4jclient.CouplingInfo, error) {
	return a.client.GetCouplingReport(ctx, projectID)
}

func (a *AnalysisAdapter) GetGoroutineLaunches(ctx context.Context, projectID string) ([]neo4jclient.GoroutineLaunch, error) {
	return a.client.GetGoroutineLaunches(ctx, projectID)
}

func (a *AnalysisAdapter) ListSnapshots(ctx context.Context, projectID string) ([]neo4jclient.Snapshot, error) {
	return a.client.ListSnapshots(ctx, projectID)
}

func (a *AnalysisAdapter) GetSnapshotDiff(ctx context.Context, projectID string, oldTime, newTime time.Time) (*neo4jclient.SnapshotDiff, error) {
	return a.client.GetSnapshotDiff(ctx, projectID, oldTime, newTime)
}
