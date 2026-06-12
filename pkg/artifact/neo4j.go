package artifact

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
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

type Neo4jProjectStructureLoader struct {
	client *neo4jclient.Client
	limit  int
}

func NewNeo4jProjectStructureLoader(client *neo4jclient.Client) *Neo4jProjectStructureLoader {
	if client == nil {
		return nil
	}
	return &Neo4jProjectStructureLoader{client: client, limit: 80}
}

func (l *Neo4jProjectStructureLoader) LoadProjectStructure(ctx context.Context, projectID uuid.UUID) (ProjectStructure, error) {
	if l == nil || l.client == nil {
		return ProjectStructure{}, fmt.Errorf("neo4j client is not configured")
	}
	limit := l.limit
	if limit <= 0 {
		limit = 80
	}
	packages, err := l.client.ListPackages(ctx, projectID.String(), "")
	if err != nil {
		return ProjectStructure{}, err
	}
	seen := make(map[string]bool, len(packages))
	paths := make([]ProjectStructurePath, 0, min(limit, len(packages)))
	truncated := false
	for _, pkg := range packages {
		pkgPath := normalizeGraphPackagePath(pkg.Path)
		if pkgPath == "" || seen[pkgPath] {
			continue
		}
		seen[pkgPath] = true
		if len(paths) >= limit {
			truncated = true
			break
		}
		paths = append(paths, ProjectStructurePath{Path: pkgPath, Kind: "package"})
	}
	return ProjectStructure{Paths: paths, Truncated: truncated}, nil
}

func normalizeGraphPackagePath(pkgPath string) string {
	value := strings.Trim(strings.TrimSpace(pkgPath), "`\"'")
	if value == "" {
		return ""
	}
	value = strings.ReplaceAll(value, `\`, "/")
	for _, marker := range []string{"/cmd/", "/pkg/", "/internal/", "/api/", "/app/", "/src/"} {
		if idx := strings.Index(value, marker); idx >= 0 {
			return strings.Trim(value[idx+1:], "/")
		}
	}
	return strings.Trim(value, "/")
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
