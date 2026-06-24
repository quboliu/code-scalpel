package query

import (
	"context"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// CodeDisplayReader is the Cards native CodeGraph projection seam. The DTOs still
// live in pkg/graph/neo4j for now; this seam removes direct *neo4j.Client knowledge
// from Graph HTTP service while a later slice can move those DTOs.
type CodeDisplayReader interface {
	ReadCodeDisplayProjection(ctx context.Context, projectID string, budget neo4jclient.CodeDisplayBudget) (*neo4jclient.CodeDisplayProjection, error)
}
