// Package readmodel owns production wiring for graph read-only Interfaces.
//
// The typed query seams live in pkg/graph/query; concrete Neo4j adapters live in
// pkg/graph/query/neo4jstore. This Module gives composition roots one canonical
// place to turn a storage client into graph read-model Interfaces, instead of
// scattering adapter constructors across RAG, API runtime, MCP, and workers.
package readmodel

import (
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query"
	"github.com/quboliu/code-scalpel/backend/pkg/graph/query/neo4jstore"
)

// Model is the graph read-model facade. Its Interface intentionally exposes
// role-shaped query seams, not Neo4j client methods.
type Model struct {
	search query.SearchReader
}

// New creates a read-model facade from already-built query Interfaces. Tests and
// alternate composition roots can pass fakes here without importing neo4jstore.
func New(search query.SearchReader) *Model {
	return &Model{search: search}
}

// NewNeo4j creates the production read model backed by Neo4j adapters.
func NewNeo4j(client *neo4jclient.Client) *Model {
	if client == nil {
		return New(nil)
	}
	return New(neo4jstore.NewSearchAdapter(client))
}

// SearchReader returns the retrieval read-model Interface used by QA/RAG.
func (m *Model) SearchReader() query.SearchReader {
	if m == nil {
		return nil
	}
	return m.search
}
