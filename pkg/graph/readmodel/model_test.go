package readmodel

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/memstore"
)

func TestModelReturnsConfiguredSearchReader(t *testing.T) {
	search := &memstore.SearchFake{}
	model := New(search)

	if got := model.SearchReader(); got != search {
		t.Fatalf("SearchReader() returned %T, want configured reader", got)
	}
}

func TestNilModelHasNoSearchReader(t *testing.T) {
	var model *Model

	if got := model.SearchReader(); got != nil {
		t.Fatalf("SearchReader() = %T, want nil", got)
	}
}
