package query

import "context"

// CatalogTypeCount stores a label and its entity count.
type CatalogTypeCount struct {
	Type  string
	Count int
}

// CatalogEntity stores a single entity row for the catalog table.
type CatalogEntity struct {
	ElementID     string
	Name          string
	QualifiedName string
	File          string
	StartLine     int
	EndLine       int
	Properties    map[string]any
}

// CatalogEntityDetail includes the entity type.
type CatalogEntityDetail struct {
	ElementID     string
	Name          string
	QualifiedName string
	Type          string
	File          string
	StartLine     int
	EndLine       int
	Properties    map[string]any
}

// EntityRelation stores a single relationship row.
type EntityRelation struct {
	Direction           string
	RelationType        string
	TargetElementID     string
	TargetName          string
	TargetQualifiedName string
	TargetType          string
	TargetFile          string
}

// CatalogReader is the graph entity catalog seam.
type CatalogReader interface {
	CatalogSummaries(ctx context.Context, projectIDs []string) (map[string][]CatalogTypeCount, error)
	CatalogSummary(ctx context.Context, projectID string) ([]CatalogTypeCount, error)
	CatalogEntities(ctx context.Context, projectID, entityType string, page, pageSize int, search string) ([]CatalogEntity, int, error)
	EntityRelations(ctx context.Context, projectID, elementID string, limit int) (*CatalogEntityDetail, []EntityRelation, error)
}
