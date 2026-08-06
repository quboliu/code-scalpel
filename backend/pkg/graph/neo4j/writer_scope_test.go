package neo4j

import (
	"strings"
	"testing"
)

func TestWriteScopePredicatesRequireExplicitScope(t *testing.T) {
	scope := normalizeWriteScope(WriteScope{Language: "Go"})

	nodePredicate := nodeScopePredicate("n", scope)
	if !strings.Contains(nodePredicate, "n.analysis_scope = $scopeName") {
		t.Fatalf("node scope predicate missing analysis_scope equality: %q", nodePredicate)
	}
	if !strings.Contains(nodePredicate, "n.language = $scopeLanguage") {
		t.Fatalf("node scope predicate missing language equality: %q", nodePredicate)
	}
	if strings.Contains(nodePredicate, "coalesce") || strings.Contains(nodePredicate, "IS NULL") {
		t.Fatalf("node scope predicate would match empty legacy scope: %q", nodePredicate)
	}

	relPredicate := relationshipScopePredicate("r", scope)
	if !strings.Contains(relPredicate, "r.analysis_scope = $scopeName") {
		t.Fatalf("relationship scope predicate missing analysis_scope equality: %q", relPredicate)
	}
	if !strings.Contains(relPredicate, "r.language = $scopeLanguage") {
		t.Fatalf("relationship scope predicate missing language equality: %q", relPredicate)
	}
	if strings.Contains(relPredicate, "coalesce") || strings.Contains(relPredicate, "IS NULL") {
		t.Fatalf("relationship scope predicate would match empty legacy scope: %q", relPredicate)
	}

	if got := nodeScopePredicate("n", normalizeWriteScope(WriteScope{})); got != "" {
		t.Fatalf("empty scope predicate = %q, want empty project-wide predicate", got)
	}
}

func TestScopedIncrementalQueriesCarryScopeConditions(t *testing.T) {
	scope := normalizeWriteScope(WriteScope{Language: "python"})

	deleteEdges := buildDeleteEdgesQuery(scope)
	assertQueryContains(t, deleteEdges, "r.analysis_scope = $scopeName")
	assertQueryContains(t, deleteEdges, "r.language = $scopeLanguage")
	assertQueryContains(t, deleteEdges, "type(r) <> 'Snapshot'")

	detectDeletes := buildDetectDeletionsQuery(scope)
	assertQueryContains(t, detectDeletes, "n.last_updated <> datetime($processTime)")
	assertQueryContains(t, detectDeletes, "n.analysis_scope = $scopeName")
	assertQueryContains(t, detectDeletes, "n.language = $scopeLanguage")

	createEdges := buildCreateEdgesQuery("CALLS", scope)
	assertQueryContains(t, createEdges, "source.analysis_scope = $scopeName")
	assertQueryContains(t, createEdges, "target.analysis_scope = $scopeName")
	assertQueryContains(t, createEdges, "source.language = $scopeLanguage")
	assertQueryContains(t, createEdges, "target.language = $scopeLanguage")

	stats := buildCollectUpsertStatsQuery(scope)
	assertQueryContains(t, stats, "(n._created = true OR n._modified = true)")
	assertQueryContains(t, stats, "n.analysis_scope = $scopeName")

	cleanup := buildCleanupUpsertMarkersQuery(scope)
	assertQueryContains(t, cleanup, "(n._created IS NOT NULL OR n._modified IS NOT NULL)")
	assertQueryContains(t, cleanup, "n.analysis_scope = $scopeName")
}

func TestUnscopedIncrementalQueriesKeepProjectWideShape(t *testing.T) {
	scope := normalizeWriteScope(WriteScope{})

	queries := []string{
		buildDeleteEdgesQuery(scope),
		buildDetectDeletionsQuery(scope),
		buildCreateEdgesQuery("CALLS", scope),
		buildCollectUpsertStatsQuery(scope),
		buildCleanupUpsertMarkersQuery(scope),
		buildUpsertNodesQuery("Function", scope),
	}
	for _, query := range queries {
		if strings.Contains(query, "analysis_scope") || strings.Contains(query, "scopeName") || strings.Contains(query, "scopeLanguage") {
			t.Fatalf("unscoped query contains scope condition:\n%s", query)
		}
	}
}

func TestScopedUpsertUsesScopeInMergeKeyAndProperties(t *testing.T) {
	scope := normalizeWriteScope(WriteScope{Language: "go"})

	query := buildUpsertNodesQuery("Function", scope)
	assertQueryContains(t, query, "analysis_scope: row.analysis_scope")

	props := map[string]any{
		"id":             "fn-main",
		"project_id":     "project-1",
		"analysis_scope": "stale",
		"language":       "stale",
	}
	applyScopeProperties(props, scope, "polyglot")
	if props["analysis_scope"] != "go" {
		t.Fatalf("analysis_scope = %v, want go", props["analysis_scope"])
	}
	if props["language"] != "go" {
		t.Fatalf("language = %v, want go", props["language"])
	}

	namedScope := normalizeWriteScope(WriteScope{Name: "backend"})
	props = map[string]any{"id": "fn-main", "project_id": "project-1"}
	applyScopeProperties(props, namedScope, "rust")
	if props["analysis_scope"] != "backend" {
		t.Fatalf("analysis_scope = %v, want backend", props["analysis_scope"])
	}
	if props["language"] != "rust" {
		t.Fatalf("language = %v, want rust fallback from result language", props["language"])
	}
}

func TestScopeParams(t *testing.T) {
	scope := normalizeWriteScope(WriteScope{Language: "Python", Name: "py-src"})
	params := scopeParams(scope)
	if params["scopeName"] != "py-src" {
		t.Fatalf("scopeName = %v, want py-src", params["scopeName"])
	}
	if params["scopeLanguage"] != "python" {
		t.Fatalf("scopeLanguage = %v, want python", params["scopeLanguage"])
	}

	if params := scopeParams(normalizeWriteScope(WriteScope{})); len(params) != 0 {
		t.Fatalf("empty scope params = %+v, want none", params)
	}
}

func assertQueryContains(t *testing.T, query, want string) {
	t.Helper()
	if !strings.Contains(query, want) {
		t.Fatalf("query missing %q:\n%s", want, query)
	}
}
