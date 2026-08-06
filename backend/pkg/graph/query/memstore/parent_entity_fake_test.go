package memstore

import (
	"context"
	"errors"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

func TestParentEntityFakeReturnsParentAndRecordsCall(t *testing.T) {
	fake := &ParentEntityFake{
		Parents: map[string]map[string]query.ParentEntity{
			"p1": {
				"method:1": {Name: "Handler", File: "handler.go", StartLine: 3, EndLine: 8},
			},
		},
	}

	got, err := fake.ParentEntity(context.Background(), "p1", "method:1")
	if err != nil {
		t.Fatalf("ParentEntity returned error: %v", err)
	}
	if got == nil || got.Name != "Handler" || got.File != "handler.go" {
		t.Fatalf("ParentEntity = %#v, want Handler in handler.go", got)
	}
	if len(fake.Calls) != 1 || fake.Calls[0].ProjectID != "p1" || fake.Calls[0].EntityID != "method:1" {
		t.Fatalf("Calls = %#v, want p1/method:1", fake.Calls)
	}
}

func TestParentEntityFakeReturnsSeededError(t *testing.T) {
	want := errors.New("boom")
	fake := &ParentEntityFake{
		Errors: map[string]map[string]error{
			"p1": {"method:1": want},
		},
	}

	_, err := fake.ParentEntity(context.Background(), "p1", "method:1")
	if !errors.Is(err, want) {
		t.Fatalf("ParentEntity err = %v, want %v", err, want)
	}
}
