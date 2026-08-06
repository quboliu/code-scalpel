package query

import "context"

// WriteConflict describes a field or variable written by multiple functions.
type WriteConflict struct {
	FieldID   string   `json:"field_id"`
	FieldName string   `json:"field_name"`
	Writers   []string `json:"writers"`
}

// GoroutineLaunch describes a goroutine launch point.
type GoroutineLaunch struct {
	LauncherID   string `json:"launcher_id"`
	LauncherName string `json:"launcher_name"`
	TargetID     string `json:"target_id"`
	TargetName   string `json:"target_name"`
	File         string `json:"file,omitempty"`
	StartLine    int    `json:"start_line,omitempty"`
}

// QualityReader is the code-quality graph seam used by Agent tools.
type QualityReader interface {
	WriteConflicts(ctx context.Context, projectID string) ([]WriteConflict, error)
	ComplexityReport(ctx context.Context, projectID string, minComplexity, limit int) ([]HotspotEntry, error)
	DeadCode(ctx context.Context, projectID string, excludePatterns []string) ([]EntitySummary, error)
	GoroutineLaunches(ctx context.Context, projectID string) ([]GoroutineLaunch, error)
}
