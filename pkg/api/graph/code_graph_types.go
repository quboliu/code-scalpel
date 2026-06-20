package graph

// CardsUaCodeGraphResponse is the UA-shaped CodeGraph read model for the Cards
// structural view. It is derived from Neo4j code facts (no second source of
// truth) and mirrors the Domain/Knowledge UA contracts so the frontend can
// consume an optional native source with the same status/diagnostics flow.
type CardsUaCodeGraphResponse struct {
	Version string             `json:"version"`
	Kind    string             `json:"kind"`
	Project CardsUaProjectMeta `json:"project"`
	Nodes   []CardsUaCodeNode  `json:"nodes"`
	Edges   []CardsUaCodeEdge  `json:"edges"`
	Layers  []CardsUaLayer     `json:"layers"`
	Tour    []CardsUaTourStep  `json:"tour"`
}

// CardsUaCodeNode is a single CodeGraph node. Type carries the UA display
// vocabulary (module/file/function/class/...) while CodeMeta.role carries the
// authoritative structural role (package/file/symbol) the adapter relies on.
type CardsUaCodeNode struct {
	ID            string         `json:"id"`
	Type          string         `json:"type"`
	Name          string         `json:"name"`
	FilePath      string         `json:"filePath,omitempty"`
	LineRange     []int          `json:"lineRange,omitempty"`
	Summary       string         `json:"summary"`
	Tags          []string       `json:"tags"`
	Complexity    string         `json:"complexity"`
	LanguageNotes string         `json:"languageNotes,omitempty"`
	CodeMeta      map[string]any `json:"codeMeta,omitempty"`
}

// CardsUaCodeEdge is a CodeGraph relationship. Hierarchy (package contains file,
// file declares symbol) is NOT carried as edges; it lives on CodeMeta. Only
// semantic relationships (calls/imports/implements/...) are emitted here.
type CardsUaCodeEdge struct {
	Source      string  `json:"source"`
	Target      string  `json:"target"`
	Type        string  `json:"type"`
	Direction   string  `json:"direction"`
	Description string  `json:"description,omitempty"`
	Weight      float64 `json:"weight"`
}
