package query

import "context"

// ParentEntity is the minimal graph entity shape needed to enrich method snippets
// with their owning struct/class context.
type ParentEntity struct {
	EntityID      string
	Name          string
	QualifiedName string
	EntityType    string
	File          string
	StartLine     int
	EndLine       int
	Signature     string
}

// ParentEntityReader provides the parent entity for a graph entity, usually a
// Method's owning struct/class. Missing parents return (nil, nil).
type ParentEntityReader interface {
	ParentEntity(ctx context.Context, projectID string, entityID string) (*ParentEntity, error)
}
