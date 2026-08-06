package graph

// CardsUaCodeGraphResponse is the UA-shaped CodeGraph read model for the Cards
// structural view. It is derived from a dedicated, budgeted Code Display
// Projection over Neo4j code facts (no second source of truth; no longer reuses
// the KnowledgeGraph fetch) and mirrors the Domain/Knowledge UA contracts so the
// frontend can consume an optional native source with the same status flow.
//
// DependencyEdges and Diagnostics are additive (task 202606201505): existing
// Nodes/Edges/Layers/Tour keep their shape; the frontend consumes DependencyEdges
// as a separate `kind:'dependencyEdge'` channel and Diagnostics for the sampling
// WarningBanner.
type CardsUaCodeGraphResponse struct {
	Version         string                      `json:"version"`
	Kind            string                      `json:"kind"`
	Project         CardsUaProjectMeta          `json:"project"`
	Nodes           []CardsUaCodeNode           `json:"nodes"`
	Edges           []CardsUaCodeEdge           `json:"edges"`
	DependencyEdges []CardsUaCodeDependencyEdge `json:"dependencyEdges"`
	Layers          []CardsUaLayer              `json:"layers"`
	Tour            []CardsUaTourStep           `json:"tour"`
	Diagnostics     CardsUaCodeDiagnostics      `json:"diagnostics"`
}

// CardsUaCodeDependencyEdge is a package→package dependency aggregated from IMPORTS
// (NOT a symbol relation). Endpoints are the normalized package grouping ids
// (= layer name / node codeMeta.packageId), so the frontend can draw layer-level
// dependency arrows. v1 emits internal→internal only; external imports are dropped
// from edges but counted in Diagnostics.Totals.Edges["dependency"].
type CardsUaCodeDependencyEdge struct {
	Source     string `json:"source"`
	Target     string `json:"target"`
	SourceRole string `json:"sourceRole"`
	TargetRole string `json:"targetRole"`
	RelType    string `json:"relType"`
	Count      int    `json:"count"`
}

// CardsUaCodeDiagnostics is the budget/sampling honesty envelope. The frontend
// surfaces Truncated + Budget when the projection is sampled.
type CardsUaCodeDiagnostics struct {
	Budget    CardsUaCodeBudget `json:"budget"`
	Truncated bool              `json:"truncated"`
	Totals    CardsUaCodeTotals `json:"totals"`
}

type CardsUaCodeBudget struct {
	MaxSymbolsTotal      int    `json:"maxSymbolsTotal"`
	MaxSymbolsPerPackage int    `json:"maxSymbolsPerPackage"`
	MinSymbolsPerPackage int    `json:"minSymbolsPerPackage"`
	PolicyVersion        string `json:"policyVersion"`
}

// CardsUaCodeTotals reports available vs returned per role (package/file/symbol)
// and per edge type (calls/returns/implements/embeds/dependency).
type CardsUaCodeTotals struct {
	Roles map[string]CardsUaCodeCount `json:"roles"`
	Edges map[string]CardsUaCodeCount `json:"edges"`
}

type CardsUaCodeCount struct {
	Available int `json:"available"`
	Returned  int `json:"returned"`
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
