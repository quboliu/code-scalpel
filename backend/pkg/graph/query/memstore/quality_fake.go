package memstore

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

type WriteConflictsCall struct {
	ProjectID string
}

type ComplexityReportCall struct {
	ProjectID     string
	MinComplexity int
	Limit         int
}

type DeadCodeCall struct {
	ProjectID       string
	ExcludePatterns []string
}

type GoroutineLaunchesCall struct {
	ProjectID string
}

// QualityFake is a scriptable in-memory query.QualityReader for tool tests.
type QualityFake struct {
	WriteConflictsFunc     func(context.Context, string) ([]query.WriteConflict, error)
	ComplexityReportFunc   func(context.Context, string, int, int) ([]query.HotspotEntry, error)
	DeadCodeFunc           func(context.Context, string, []string) ([]query.EntitySummary, error)
	GoroutineLaunchesFunc  func(context.Context, string) ([]query.GoroutineLaunch, error)
	WriteConflictsCalls    []WriteConflictsCall
	ComplexityReportCalls  []ComplexityReportCall
	DeadCodeCalls          []DeadCodeCall
	GoroutineLaunchesCalls []GoroutineLaunchesCall
}

var _ query.QualityReader = (*QualityFake)(nil)

func (f *QualityFake) WriteConflicts(ctx context.Context, projectID string) ([]query.WriteConflict, error) {
	if f != nil {
		f.WriteConflictsCalls = append(f.WriteConflictsCalls, WriteConflictsCall{ProjectID: projectID})
		if f.WriteConflictsFunc != nil {
			return f.WriteConflictsFunc(ctx, projectID)
		}
	}
	return nil, nil
}

func (f *QualityFake) ComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]query.HotspotEntry, error) {
	if f != nil {
		f.ComplexityReportCalls = append(f.ComplexityReportCalls, ComplexityReportCall{
			ProjectID:     projectID,
			MinComplexity: minComplexity,
			Limit:         limit,
		})
		if f.ComplexityReportFunc != nil {
			return f.ComplexityReportFunc(ctx, projectID, minComplexity, limit)
		}
	}
	return nil, nil
}

func (f *QualityFake) DeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]query.EntitySummary, error) {
	if f != nil {
		f.DeadCodeCalls = append(f.DeadCodeCalls, DeadCodeCall{
			ProjectID:       projectID,
			ExcludePatterns: append([]string(nil), excludePatterns...),
		})
		if f.DeadCodeFunc != nil {
			return f.DeadCodeFunc(ctx, projectID, excludePatterns)
		}
	}
	return nil, nil
}

func (f *QualityFake) GoroutineLaunches(ctx context.Context, projectID string) ([]query.GoroutineLaunch, error) {
	if f != nil {
		f.GoroutineLaunchesCalls = append(f.GoroutineLaunchesCalls, GoroutineLaunchesCall{ProjectID: projectID})
		if f.GoroutineLaunchesFunc != nil {
			return f.GoroutineLaunchesFunc(ctx, projectID)
		}
	}
	return nil, nil
}
