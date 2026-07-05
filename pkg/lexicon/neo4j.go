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
)

type readTransactor interface {
	ExecuteRead(ctx context.Context, work func(tx neo4jdriver.ManagedTransaction) (any, error)) (any, error)
}

type Neo4jGraphReader struct {
	client readTransactor
}

func NewNeo4jGraphReader(client readTransactor) *Neo4jGraphReader {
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
		query := fmt.Sprintf(`
			MATCH (n:Entity {project_id: $projectId})
			WHERE NOT n:Deleted
			  AND any(l IN labels(n) WHERE l IN [
				'Package', 'Module', 'File',
				'Function', 'Method',
				'Class', 'Struct', 'Interface',
				'Enum', 'NamedType', 'TypeAlias'
			  ])
			WITH n, coalesce(n.file, n.path, '') AS source_ref
			WITH n, source_ref, toLower(trim(source_ref)) AS source_ref_lc
			WHERE source_ref_lc <> ''
			  AND %s
			RETURN n.id AS id, n.name AS name, n.qualified_name AS qname,
			       n.file AS file, n.path AS path,
			       n.start_line AS start_line, n.end_line AS end_line,
			       n.exported AS exported,
			       [l IN labels(n) WHERE l <> 'Entity' AND l <> 'Deleted' | l][0] AS kind
			ORDER BY source_ref_lc, kind, qname, name, id
		`, localSourceRefCypherPredicate("source_ref_lc"))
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
			file := localProjectSourceRef(recordString(record, "file"), recordString(record, "path"))
			if file == "" {
				continue
			}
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
		cursor, err := tx.Run(ctx, fmt.Sprintf(`
			MATCH (n:Entity {project_id: $projectId})
			WHERE NOT n:Deleted
			WITH n, coalesce(n.file, n.path, '') AS source_ref
			WITH n, source_ref, toLower(trim(source_ref)) AS source_ref_lc
			WHERE source_ref_lc <> ''
			  AND %s
			RETURN count(n) AS count
		`, localSourceRefCypherPredicate("source_ref_lc")), map[string]any{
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

func (r *Neo4jGraphReader) ProjectTopology(ctx context.Context, projectID uuid.UUID) (ProjectTopology, error) {
	if r == nil || r.client == nil {
		return ProjectTopology{}, fmt.Errorf("neo4j client is not configured")
	}
	result, err := r.client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		packages, err := readPackageTopology(ctx, tx, projectID)
		if err != nil {
			return ProjectTopology{}, err
		}
		edges, err := readPackageDependencies(ctx, tx, projectID)
		if err != nil {
			return ProjectTopology{}, err
		}
		return ProjectTopology{Packages: packages, Edges: edges}, nil
	})
	if err != nil {
		return ProjectTopology{}, err
	}
	return result.(ProjectTopology), nil
}

func readPackageTopology(ctx context.Context, tx neo4jdriver.ManagedTransaction, projectID uuid.UUID) ([]PackageTopology, error) {
	cursor, err := tx.Run(ctx, fmt.Sprintf(`
		MATCH (n:Entity {project_id: $projectId})
		WHERE NOT n:Deleted
		WITH n, coalesce(n.file, n.path, '') AS source_ref
		WITH n, source_ref, toLower(trim(source_ref)) AS source_ref_lc
		WHERE source_ref_lc <> ''
		  AND %s
		RETURN n.id AS id,
		       n.name AS name,
		       n.qualified_name AS qname,
		       n.file AS file,
		       n.path AS path,
		       labels(n) AS labels
	`, localSourceRefCypherPredicate("source_ref_lc")), map[string]any{"projectId": projectID.String()})
	if err != nil {
		return nil, err
	}
	byScope := map[string]*PackageTopology{}
	for cursor.Next(ctx) {
		record := cursor.Record()
		scopeRef := topPackageScope(localProjectSourceRef(recordString(record, "file"), recordString(record, "path")))
		if scopeRef == "" || scopeRef == "project" {
			continue
		}
		pkg := byScope[scopeRef]
		if pkg == nil {
			pkg = &PackageTopology{ScopeRef: scopeRef, NodeID: "package:" + scopeRef}
			byScope[scopeRef] = pkg
		}
		pkg.NodeCount++
		if hasRecordLabel(record, "File") {
			pkg.FileCount++
		}
		if hasAnyRecordLabel(record, "Function", "Method", "Class", "Struct", "Interface", "Enum", "NamedType", "TypeAlias") {
			pkg.SymbolCount++
		}
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	packages := make([]PackageTopology, 0, len(byScope))
	for _, pkg := range byScope {
		packages = append(packages, *pkg)
	}
	sort.Slice(packages, func(i, j int) bool {
		if packages[i].NodeCount != packages[j].NodeCount {
			return packages[i].NodeCount > packages[j].NodeCount
		}
		return packages[i].ScopeRef < packages[j].ScopeRef
	})
	if len(packages) > 80 {
		packages = packages[:80]
	}
	return packages, nil
}

func readPackageDependencies(ctx context.Context, tx neo4jdriver.ManagedTransaction, projectID uuid.UUID) ([]PackageDependency, error) {
	cursor, err := tx.Run(ctx, fmt.Sprintf(`
		MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
		WHERE NOT a:Deleted AND NOT b:Deleted
		WITH a, b, r,
		     coalesce(a.file, a.path, '') AS from_ref,
		     coalesce(b.file, b.path, '') AS to_ref
		WITH r, from_ref, to_ref,
		     toLower(trim(from_ref)) AS from_ref_lc,
		     toLower(trim(to_ref)) AS to_ref_lc
		WHERE from_ref_lc <> ''
		  AND to_ref_lc <> ''
		  AND %s
		  AND %s
		RETURN from_ref AS from_ref,
		       to_ref AS to_ref,
		       type(r) AS kind,
		       count(r) AS count
		LIMIT 5000
	`, localSourceRefCypherPredicate("from_ref_lc"), localSourceRefCypherPredicate("to_ref_lc")), map[string]any{"projectId": projectID.String()})
	if err != nil {
		return nil, err
	}
	byKey := map[string]PackageDependency{}
	for cursor.Next(ctx) {
		record := cursor.Record()
		from := topPackageScope(recordString(record, "from_ref"))
		to := topPackageScope(recordString(record, "to_ref"))
		if from == "" || to == "" || from == to {
			continue
		}
		kind := topologyRelationKind(recordString(record, "kind"))
		key := from + "\x00" + to + "\x00" + kind
		edge := byKey[key]
		edge.From = from
		edge.To = to
		edge.Kind = kind
		edge.Count += max(1, recordInt(record, "count"))
		byKey[key] = edge
	}
	if err := cursor.Err(); err != nil {
		return nil, err
	}
	edges := make([]PackageDependency, 0, len(byKey))
	for _, edge := range byKey {
		edges = append(edges, edge)
	}
	sort.Slice(edges, func(i, j int) bool {
		if edges[i].Count != edges[j].Count {
			return edges[i].Count > edges[j].Count
		}
		if edges[i].From != edges[j].From {
			return edges[i].From < edges[j].From
		}
		if edges[i].To != edges[j].To {
			return edges[i].To < edges[j].To
		}
		return edges[i].Kind < edges[j].Kind
	})
	if len(edges) > 120 {
		edges = edges[:120]
	}
	return edges, nil
}

func localSourceRefCypherPredicate(ref string) string {
	return fmt.Sprintf(`(
		%[1]s CONTAINS '/source/' OR (
			NOT %[1]s STARTS WITH '/'
			AND NOT %[1]s STARTS WITH 'usr/local/go/'
			AND NOT %[1]s STARTS WITH 'usr/lib/go/'
			AND NOT %[1]s STARTS WITH 'goroot/'
			AND NOT %[1]s STARTS WITH 'go/pkg/mod/'
			AND NOT %[1]s STARTS WITH 'tmp/'
			AND NOT %[1]s STARTS WITH 'var/tmp/'
			AND NOT %[1]s STARTS WITH 'home/'
			AND NOT %[1]s CONTAINS '/pkg/mod/'
		)
	)`, ref)
}

func localProjectSourceRef(refs ...string) string {
	for _, ref := range refs {
		normalized := normalizeProjectPath(ref)
		if isProjectRelativeFile(normalized) {
			return normalized
		}
	}
	return ""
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

func topPackageScope(ref string) string {
	ref = normalizeProjectPath(ref)
	if ref == "" {
		return ""
	}
	if strings.Contains(ref, ".") && !strings.Contains(ref, "/") {
		parts := strings.Split(ref, ".")
		if len(parts) >= 2 {
			return strings.Join(parts[:2], ".")
		}
		return ref
	}
	parts := strings.Split(ref, "/")
	clean := make([]string, 0, len(parts))
	for _, part := range parts {
		if part == "" || strings.Contains(part, ".go:") {
			break
		}
		if strings.HasSuffix(part, ".go") {
			break
		}
		clean = append(clean, part)
		if len(clean) >= 2 {
			break
		}
	}
	if len(clean) == 0 {
		return ""
	}
	return strings.Join(clean, "/")
}

func topologyRelationKind(kind string) string {
	kind = strings.ToLower(strings.TrimSpace(kind))
	switch {
	case strings.Contains(kind, "call") || strings.Contains(kind, "invoke"):
		return "call"
	case strings.Contains(kind, "import") || strings.Contains(kind, "depend") || strings.Contains(kind, "refer") || strings.Contains(kind, "use"):
		return "dependency"
	default:
		return "relation"
	}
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

func hasRecordLabel(record *neo4jdriver.Record, label string) bool {
	return hasAnyRecordLabel(record, label)
}

func hasAnyRecordLabel(record *neo4jdriver.Record, labels ...string) bool {
	value, ok := record.Get("labels")
	if !ok || value == nil {
		return false
	}
	want := map[string]bool{}
	for _, label := range labels {
		want[label] = true
	}
	switch got := value.(type) {
	case []any:
		for _, item := range got {
			if want[fmt.Sprint(item)] {
				return true
			}
		}
	case []string:
		for _, item := range got {
			if want[item] {
				return true
			}
		}
	}
	return false
}
