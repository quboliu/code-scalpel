package lexicon

import (
	"context"
	"fmt"
	"path"
	"sort"
	"strings"

	"github.com/google/uuid"
	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

type Neo4jGraphReader struct {
	client *neo4jclient.Client
}

func NewNeo4jGraphReader(client *neo4jclient.Client) *Neo4jGraphReader {
	if client == nil {
		return nil
	}
	return &Neo4jGraphReader{client: client}
}

func (r *Neo4jGraphReader) ListSymbolCandidates(ctx context.Context, projectID uuid.UUID, limit int) ([]Candidate, error) {
	if r == nil || r.client == nil {
		return nil, fmt.Errorf("neo4j client is not configured")
	}
	result, err := r.client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		query := `
			MATCH (n:Entity {project_id: $projectId})
			WHERE NOT n:Deleted
			  AND any(l IN labels(n) WHERE l IN [
				'Package', 'Module', 'File',
				'Function', 'Method',
				'Class', 'Struct', 'Interface',
				'Enum', 'NamedType', 'TypeAlias'
			  ])
			RETURN n.id AS id, n.name AS name, n.qualified_name AS qname,
			       n.file AS file, n.start_line AS start_line, n.end_line AS end_line,
			       n.exported AS exported,
			       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind
			ORDER BY kind, qname, name, id
		`
		params := map[string]any{
			"projectId": projectID.String(),
		}
		if limit > 0 {
			query += "\nLIMIT $limit"
			params["limit"] = limit
		}
		cursor, err := tx.Run(ctx, query, params)
		if err != nil {
			return nil, err
		}
		var candidates []Candidate
		for cursor.Next(ctx) {
			record := cursor.Record()
			term := recordString(record, "name")
			if term == "" {
				term = recordString(record, "qname")
			}
			if !validTerm(term) {
				continue
			}
			file := recordString(record, "file")
			file = normalizeProjectPath(file)
			qname := recordString(record, "qname")
			scope, scopeRef := symbolScope(file, qname)
			kind := strings.ToLower(recordString(record, "kind"))
			candidates = append(candidates, Candidate{
				Term:       term,
				Scope:      scope,
				ScopeRef:   scopeRef,
				Kind:       kind,
				DomainHint: kind,
				Frequency:  1,
				Exported:   recordBool(record, "exported"),
				Evidence: []Evidence{{
					Source:    "graph",
					NodeID:    recordString(record, "id"),
					File:      file,
					StartLine: recordInt(record, "start_line"),
					EndLine:   recordInt(record, "end_line"),
					Anchor:    qname,
				}},
			})
		}
		return candidates, cursor.Err()
	})
	if err != nil {
		return nil, err
	}
	candidates := result.([]Candidate)
	sort.Slice(candidates, func(i, j int) bool {
		if candidates[i].ScopeRef != candidates[j].ScopeRef {
			return candidates[i].ScopeRef < candidates[j].ScopeRef
		}
		return strings.ToLower(candidates[i].Term) < strings.ToLower(candidates[j].Term)
	})
	return candidates, nil
}

func (r *Neo4jGraphReader) CountProjectNodes(ctx context.Context, projectID uuid.UUID) (int, error) {
	if r == nil || r.client == nil {
		return 0, fmt.Errorf("neo4j client is not configured")
	}
	result, err := r.client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity {project_id: $projectId})
			WHERE NOT n:Deleted
			RETURN count(n) AS count
		`, map[string]any{
			"projectId": projectID.String(),
		})
		if err != nil {
			return nil, err
		}
		if !cursor.Next(ctx) {
			return 0, cursor.Err()
		}
		return recordInt(cursor.Record(), "count"), cursor.Err()
	})
	if err != nil {
		return 0, err
	}
	return result.(int), nil
}

func symbolScope(file string, qname string) (string, string) {
	if file != "" {
		dir := path.Dir(file)
		if dir == "." || dir == "/" {
			dir = "project"
		}
		return models.LexiconScopeModule, dir
	}
	if qname != "" {
		parts := strings.Split(qname, ".")
		if len(parts) > 1 {
			return models.LexiconScopeModule, strings.Join(parts[:len(parts)-1], ".")
		}
	}
	return models.LexiconScopeProject, "project"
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

func recordInt(record *neo4jdriver.Record, key string) int {
	value, ok := record.Get(key)
	if !ok || value == nil {
		return 0
	}
	switch n := value.(type) {
	case int:
		return n
	case int64:
		return int(n)
	case float64:
		return int(n)
	default:
		return 0
	}
}

func recordBool(record *neo4jdriver.Record, key string) bool {
	value, ok := record.Get(key)
	if !ok || value == nil {
		return false
	}
	switch b := value.(type) {
	case bool:
		return b
	case string:
		return strings.EqualFold(b, "true") || strings.EqualFold(b, "public") || strings.EqualFold(b, "exported")
	default:
		return false
	}
}
