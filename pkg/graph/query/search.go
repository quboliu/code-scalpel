// Package query is the deep "graph query / 子图快照" module: a small set of
// read-only, project-scoped seams over the knowledge graph (知识图谱) that hide
// Cypher construction, project_id scoping, and result decoding behind domain-shaped
// interfaces. Callers (RAG, agent tools, MCP, HTTP) depend on the narrow role
// interface they need; production wires a Neo4j adapter (pkg/graph/query/neo4jstore)
// and tests wire an in-memory adapter (pkg/graph/query/memstore) — two adapters, so
// the seam is real and fusion/retrieval logic is unit-testable without a live Neo4j.
//
// Design: task 202606081408-graph-query-snapshot-module (03-design §3, hybrid).
// This file is slice S-1: the SearchReader seam that frees pkg/rag from *neo4j.Client.
package query

import "context"

// EntityHit is a search/retrieval hit — a knowledge-graph entity with a relevance
// score. Its fields mirror what retrieval callers consume; it is the domain shape
// adapters return (the Neo4j adapter decodes driver rows into this; the in-memory
// adapter produces it directly).
type EntityHit struct {
	EntityID      string
	Name          string
	QualifiedName string
	EntityType    string
	File          string
	StartLine     int
	EndLine       int
	Score         float64
	Signature     string
}

// SearchReader is the retrieval seam: semantic (vector) + lexical (fulltext) entity
// search and 1-hop neighbor expansion over the knowledge graph.
//
// Contract / invariants:
//   - Read-only: no method mutates the graph.
//   - Project-scoped: projectID is a REQUIRED argument; an empty projectID yields
//     no cross-project leakage (adapters scope every query to it). It is not
//     spliced into any query text by callers — scoping lives inside the adapter.
//   - Ordering: VectorSearch / FulltextSearch return hits in descending Score.
//   - topK <= 0 means "adapter default"; adapters cap results to topK otherwise.
//   - Neighbors returns, per requested entity ID, its 1-hop neighbor entity IDs
//     (direction-agnostic); a missing key means "no neighbors", not an error.
//
// Two adapters satisfy it (Neo4j prod + in-memory test), which is what makes
// pkg/rag's RRF fusion testable without Neo4j.
type SearchReader interface {
	VectorSearch(ctx context.Context, projectID string, embedding []float32, topK int) ([]EntityHit, error)
	FulltextSearch(ctx context.Context, projectID string, query string, topK int) ([]EntityHit, error)
	Neighbors(ctx context.Context, projectID string, entityIDs []string) (map[string][]string, error)
}
