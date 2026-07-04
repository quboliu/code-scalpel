package neo4j

import (
	"errors"
	"testing"
)

func TestEquivalentVectorIndexAlreadyExistsIsIdempotent(t *testing.T) {
	err := errors.New("Neo.ClientError.Schema.EquivalentSchemaRuleAlreadyExists: An equivalent index already exists")
	if !isEquivalentVectorIndexAlreadyExists(err) {
		t.Fatal("expected equivalent vector index error to be idempotent")
	}
	if isEquivalentVectorIndexAlreadyExists(errors.New("Neo.TransientError.Database.Unavailable")) {
		t.Fatal("unexpected idempotent classification for unrelated error")
	}
}
