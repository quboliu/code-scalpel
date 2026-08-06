package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestEntitySearchFakeUsesScriptedFunctionAndRecordsCall(t *testing.T) {
	fake := &EntitySearchFake{
		SearchEntitiesFunc: func(_ context.Context, projectID, keyword, kind string, limit int) ([]query.EntitySummary, error) {
			return []query.EntitySummary{{ID: projectID, Name: keyword, Kind: kind, StartLine: limit}}, nil
		},
	}

	got, err := fake.SearchEntities(context.Background(), "p1", "Serve", "Function", 7)
	if err != nil {
		t.Fatalf("SearchEntities returned error: %v", err)
	}
	if len(fake.SearchEntitiesCalls) != 1 || fake.SearchEntitiesCalls[0] != (SearchEntitiesCall{ProjectID: "p1", Keyword: "Serve", Kind: "Function", Limit: 7}) {
		t.Fatalf("calls = %#v, want p1/Serve/Function/7", fake.SearchEntitiesCalls)
	}
	if len(got) != 1 || got[0].Name != "Serve" || got[0].Kind != "Function" || got[0].StartLine != 7 {
		t.Fatalf("entities = %#v, want scripted entity", got)
	}
}
