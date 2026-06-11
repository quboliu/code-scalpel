package artifact

import (
	"context"
	"fmt"
	"strings"

	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"

	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

type Neo4jEmbeddingGraph struct {
	client *neo4jclient.Client
}

func NewNeo4jEmbeddingGraph(client *neo4jclient.Client) *Neo4jEmbeddingGraph {
	if client == nil {
		return nil
	}
	return &Neo4jEmbeddingGraph{client: client}
}

func (g *Neo4jEmbeddingGraph) EnsureVectorIndex(ctx context.Context, dimensions int) error {
	if g == nil || g.client == nil {
		return fmt.Errorf("neo4j client is not configured")
	}
	return g.client.EnsureVectorIndex(ctx, dimensions)
}

func (g *Neo4jEmbeddingGraph) WriteEmbeddings(ctx context.Context, projectID string, embeddings map[string][]float32) error {
	if g == nil || g.client == nil {
		return fmt.Errorf("neo4j client is not configured")
	}
	return g.client.WriteEmbeddings(ctx, projectID, embeddings)
}

func (g *Neo4jEmbeddingGraph) ListEmbeddingCandidates(ctx context.Context, projectID string, afterID string, limit int) ([]EmbeddingCandidate, error) {
	if g == nil || g.client == nil {
		return nil, fmt.Errorf("neo4j client is not configured")
	}
	if limit <= 0 {
		limit = defaultLimit
	}
	result, err := g.client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity)
			WHERE n.project_id = $projectId
			  AND n.embedding IS NULL
			  AND n.id > $afterId
			  AND NOT n:Deleted
			  AND any(l IN labels(n) WHERE l IN [
				'Package', 'Module', 'File',
				'Function', 'Method',
				'Class', 'Struct', 'Interface',
				'Enum', 'NamedType', 'TypeAlias'
			  ])
			RETURN n.id AS id, n.name AS name, n.qualified_name AS qname,
			       n.file AS file, n.signature AS signature,
			       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind
			ORDER BY id
			LIMIT $limit
		`, map[string]any{
			"projectId": projectID,
			"afterId":   afterID,
			"limit":     limit,
		})
		if err != nil {
			return nil, err
		}

		candidates := make([]EmbeddingCandidate, 0, limit)
		for cursor.Next(ctx) {
			record := cursor.Record()
			id := recordString(record, "id")
			if id == "" {
				continue
			}
			parts := []string{recordString(record, "kind") + ":"}
			if qname := recordString(record, "qname"); qname != "" {
				parts = append(parts, qname)
			} else if name := recordString(record, "name"); name != "" {
				parts = append(parts, name)
			}
			if sig := recordString(record, "signature"); sig != "" {
				parts = append(parts, "signature: "+sig)
			}
			if file := recordString(record, "file"); file != "" {
				parts = append(parts, "file: "+file)
			}
			candidates = append(candidates, EmbeddingCandidate{
				ID:   id,
				Text: strings.Join(parts, " "),
			})
		}
		return candidates, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	return result.([]EmbeddingCandidate), nil
}

func recordString(record *neo4jdriver.Record, key string) string {
	value, ok := record.Get(key)
	if !ok || value == nil {
		return ""
	}
	if str, ok := value.(string); ok {
		return str
	}
	return fmt.Sprint(value)
}
