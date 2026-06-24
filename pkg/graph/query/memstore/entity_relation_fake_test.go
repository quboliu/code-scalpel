package memstore

import (
	"context"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestEntityRelationFakeImpactUsesScriptedFunctionAndRecordsCall(t *testing.T) {
	fake := &EntityRelationFake{
		ImpactFunc: func(_ context.Context, projectID, entityID string, maxDepth int) (*query.ImpactReport, error) {
			return &query.ImpactReport{
				DirectCallers:     []query.EntitySummary{{ID: projectID}},
				AffectedPackages:  []string{entityID},
				TransitiveCallers: []query.CallerInfo{{Depth: maxDepth}},
			}, nil
		},
	}

	got, err := fake.Impact(context.Background(), "p1", "svc", 4)
	if err != nil {
		t.Fatalf("Impact returned error: %v", err)
	}
	if len(fake.ImpactCalls) != 1 || fake.ImpactCalls[0] != (ImpactCall{ProjectID: "p1", EntityID: "svc", MaxDepth: 4}) {
		t.Fatalf("calls = %#v, want p1/svc/4", fake.ImpactCalls)
	}
	if len(got.AffectedPackages) != 1 || got.AffectedPackages[0] != "svc" || got.TransitiveCallers[0].Depth != 4 {
		t.Fatalf("impact = %#v, want scripted impact", got)
	}
}

func TestEntityRelationFakeRecordsRelationCalls(t *testing.T) {
	fake := &EntityRelationFake{}

	if _, err := fake.Implementations(context.Background(), "p1", "iface"); err != nil {
		t.Fatalf("Implementations returned error: %v", err)
	}
	if _, err := fake.InterfacesOf(context.Background(), "p1", "typ"); err != nil {
		t.Fatalf("InterfacesOf returned error: %v", err)
	}
	if _, err := fake.FieldAccess(context.Background(), "p1", "field"); err != nil {
		t.Fatalf("FieldAccess returned error: %v", err)
	}

	if len(fake.ImplementationsCalls) != 1 || fake.ImplementationsCalls[0] != (ImplementationsCall{ProjectID: "p1", InterfaceID: "iface"}) {
		t.Fatalf("implementation calls = %#v", fake.ImplementationsCalls)
	}
	if len(fake.InterfacesOfCalls) != 1 || fake.InterfacesOfCalls[0] != (InterfacesOfCall{ProjectID: "p1", TypeID: "typ"}) {
		t.Fatalf("interfaces calls = %#v", fake.InterfacesOfCalls)
	}
	if len(fake.FieldAccessCalls) != 1 || fake.FieldAccessCalls[0] != (FieldAccessCall{ProjectID: "p1", FieldID: "field"}) {
		t.Fatalf("field access calls = %#v", fake.FieldAccessCalls)
	}
}
