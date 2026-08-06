package memstore

import (
	"context"
	"errors"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
)

// TestRawFake_RejectsRaw confirms the escape-hatch tripwire: the in-memory adapter
// refuses raw Cypher, so tests/backend-portable code are forced onto the typed seams.
func TestRawFake_RejectsRaw(t *testing.T) {
	_, err := RawFake{}.RawCypher(context.Background(), "proj-1", "MATCH (n) RETURN n", 10)
	if !errors.Is(err, query.ErrRawUnsupported) {
		t.Fatalf("RawFake.RawCypher err = %v; want ErrRawUnsupported", err)
	}
}
