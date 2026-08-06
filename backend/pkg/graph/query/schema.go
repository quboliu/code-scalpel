package query

import "context"

// GraphSchemaReader provides the textual graph schema used to prompt text-to-Cypher QA.
type GraphSchemaReader interface {
	GraphSchema(ctx context.Context, projectID string) (string, error)
}
