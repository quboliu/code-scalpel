// Package rag implements the Retrieval-Augmented Generation pipeline
// for semantic code understanding over the knowledge graph.
package rag

// RetrievalResult represents a single retrieved item from any retrieval source.
type RetrievalResult struct {
	// EntityID is the graph node identifier.
	EntityID string
	// Name is the entity name (e.g. function name).
	Name string
	// QualifiedName is the fully qualified name.
	QualifiedName string
	// EntityType is the node label (Function, Method, Struct, etc.).
	EntityType string
	// File is the source file path.
	File string
	// StartLine and EndLine locate the entity in the source file.
	StartLine int
	EndLine   int
	// Score is the retrieval relevance score (0-1 for vector, rank-based for graph).
	Score float64
	// Source indicates the retrieval origin: "vector", "graph", or "hybrid".
	Source string
	// GraphDistance is the hop distance from the query-related node (0 if N/A).
	GraphDistance int
	// Snippet is the source code content (populated during context assembly).
	Snippet string
	// Signature is the function/method signature if available.
	Signature string
	// Relations summarizes key relationships (e.g. "called by A, B; calls C, D").
	Relations string
	// PackageName is the containing package.
	PackageName string
}

// RAGContext is the assembled context passed to the LLM for generation.
type RAGContext struct {
	// Question is the original user question.
	Question string
	// RewrittenQuery is the query after LLM rewriting (may equal Question).
	RewrittenQuery string
	// Results are the ranked retrieval results with code snippets.
	Results []RetrievalResult
	// GraphSchema is the knowledge graph schema summary.
	GraphSchema string
	// Cypher is the generated Cypher query (if any).
	Cypher string
}

// SSEEvent represents a Server-Sent Event for streaming QA responses.
type SSEEvent struct {
	Event string `json:"event"`
	Data  any    `json:"data"`
}

// QAStreamSources is sent as the "retrieval" SSE event.
type QAStreamSources struct {
	Sources []RetrievalSource `json:"sources"`
}

// RetrievalSource is a simplified retrieval result for the frontend.
type RetrievalSource struct {
	Name          string  `json:"name"`
	QualifiedName string  `json:"qualified_name"`
	EntityType    string  `json:"entity_type"`
	File          string  `json:"file"`
	StartLine     int     `json:"start_line"`
	EndLine       int     `json:"end_line"`
	Score         float64 `json:"score"`
	Source        string  `json:"source"`
}

// PipelineMetadata contains observability data for the entire RAG pipeline.
type PipelineMetadata struct {
	Steps   []PipelineStep `json:"steps"`
	TotalMs int64          `json:"total_ms"`
	Usage   *TokenUsage    `json:"usage,omitempty"`
}

// TokenUsage tracks token consumption for a pipeline run.
type TokenUsage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

// PipelineStep records metrics for a single pipeline step.
type PipelineStep struct {
	Name       string  `json:"name"`
	Channel    string  `json:"channel"` // "vector", "keyword", "graph", "rerank", "context", "llm"
	HitCount   int     `json:"hit_count,omitempty"`
	Confidence float64 `json:"confidence,omitempty"`
	DurationMs int64   `json:"duration_ms"`
	Detail     string  `json:"detail,omitempty"`
}

// QAStreamDelta is sent as the "delta" SSE event.
type QAStreamDelta struct {
	Content string `json:"content"`
}

// QAStreamDone is sent as the "done" SSE event.
type QAStreamDone struct {
	Cypher  string            `json:"cypher,omitempty"`
	Sources []RetrievalSource `json:"sources,omitempty"`
}
