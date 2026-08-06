package query

import "context"

// EntitySearchReader is the exact entity lookup seam used by Agent tools.
type EntitySearchReader interface {
	SearchEntities(ctx context.Context, projectID, keyword, kind string, limit int) ([]EntitySummary, error)
}
