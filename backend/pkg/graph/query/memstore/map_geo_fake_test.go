package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestMapGeoFakeReturnsProjectScopedVersionAndFacts(t *testing.T) {
	fake := &MapGeoFake{
		Versions: map[string]string{"p1": "layout-v1"},
		Facts:    map[string]query.MapGeoFacts{"p1": {Membership: map[string]string{"m1": "c1"}}},
	}

	version, err := fake.LatestMapGeoVersion(context.Background(), "p1")
	if err != nil {
		t.Fatalf("LatestMapGeoVersion returned error: %v", err)
	}
	if version != "layout-v1" {
		t.Fatalf("version = %q, want layout-v1", version)
	}

	facts, err := fake.ReadMapGeoFacts(context.Background(), "p1")
	if err != nil {
		t.Fatalf("ReadMapGeoFacts returned error: %v", err)
	}
	if facts.Membership["m1"] != "c1" {
		t.Fatalf("facts = %+v, want seeded membership", facts)
	}
}
