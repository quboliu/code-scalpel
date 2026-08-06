package tools

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestSearchEntitiesToolUsesEntitySearchReader(t *testing.T) {
	fake := &memstore.EntitySearchFake{
		SearchEntitiesFunc: func(_ context.Context, projectID, keyword, kind string, limit int) ([]query.EntitySummary, error) {
			return []query.EntitySummary{{ID: projectID, Name: keyword, Kind: kind, StartLine: limit}}, nil
		},
	}
	tool := &SearchEntitiesTool{Search: fake}

	got, err := tool.Execute(context.Background(), map[string]any{
		"project_id": "p1",
		"keyword":    "Serve",
		"kind":       "Function",
		"limit":      9,
	})
	if err != nil {
		t.Fatalf("Execute returned error: %v", err)
	}
	entities, ok := got.([]query.EntitySummary)
	if !ok {
		t.Fatalf("Execute returned %T, want []query.EntitySummary", got)
	}
	if len(entities) != 1 || entities[0].Name != "Serve" || entities[0].Kind != "Function" || entities[0].StartLine != 9 {
		t.Fatalf("entities = %#v, want scripted entity", entities)
	}
	if len(fake.SearchEntitiesCalls) != 1 || fake.SearchEntitiesCalls[0] != (memstore.SearchEntitiesCall{ProjectID: "p1", Keyword: "Serve", Kind: "Function", Limit: 9}) {
		t.Fatalf("calls = %#v, want p1/Serve/Function/9", fake.SearchEntitiesCalls)
	}
}

func TestSearchEntitiesToolReturnConfiguredError(t *testing.T) {
	_, err := (&SearchEntitiesTool{}).Execute(context.Background(), map[string]any{"project_id": "p1", "keyword": "Serve"})
	if err == nil {
		t.Fatalf("Execute returned nil error, want reader configuration error")
	}
}
