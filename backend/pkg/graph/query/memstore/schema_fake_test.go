package memstore

import (
	"context"
	"errors"
	"testing"
)

func TestGraphSchemaFakeReturnsSchemaAndRecordsCall(t *testing.T) {
	fake := &GraphSchemaFake{Schemas: map[string]string{"p1": "schema text"}}

	got, err := fake.GraphSchema(context.Background(), "p1")
	if err != nil {
		t.Fatalf("GraphSchema returned error: %v", err)
	}
	if got != "schema text" {
		t.Fatalf("schema = %q, want seeded schema", got)
	}
	if len(fake.Calls) != 1 || fake.Calls[0] != "p1" {
		t.Fatalf("calls = %#v, want p1", fake.Calls)
	}
}

func TestGraphSchemaFakeReturnsSeededError(t *testing.T) {
	want := errors.New("schema unavailable")
	fake := &GraphSchemaFake{Errors: map[string]error{"p1": want}}

	_, err := fake.GraphSchema(context.Background(), "p1")
	if !errors.Is(err, want) {
		t.Fatalf("err = %v, want %v", err, want)
	}
}
