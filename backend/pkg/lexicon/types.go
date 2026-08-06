package lexicon

import (
	"context"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/generation"
)

const (
	DefaultCandidateLimit  = 2000
	DefaultBucketLimit     = 80
	DefaultSymbolFileLimit = 400
	DefaultSymbolTermLimit = 1200
)

type SourceFileEntry struct {
	Path  string
	Name  string
	IsDir bool
	Size  int64
}

type SourceFileProvider interface {
	ListProjectFiles(ctx context.Context, projectID string) ([]SourceFileEntry, int, int, error)
	GetContentByProjectID(ctx context.Context, projectID, filePath string) (string, error)
}

type Evidence struct {
	Source    string `json:"source"`
	NodeID    string `json:"node_id,omitempty"`
	File      string `json:"file,omitempty"`
	StartLine int    `json:"start_line,omitempty"`
	EndLine   int    `json:"end_line,omitempty"`
	Anchor    string `json:"anchor,omitempty"`
}

type Candidate struct {
	Term       string     `json:"term"`
	Scope      string     `json:"scope"`
	ScopeRef   string     `json:"scope_ref"`
	Kind       string     `json:"kind"`
	DomainHint string     `json:"domain_hint,omitempty"`
	Frequency  int        `json:"frequency"`
	Exported   bool       `json:"exported,omitempty"`
	Category   string     `json:"category,omitempty"`
	Definition string     `json:"definition,omitempty"`
	Usage      string     `json:"usage,omitempty"`
	Evidence   []Evidence `json:"evidence"`
}

type NormalizedTerm struct {
	EntryKind      string     `json:"entry_kind,omitempty"`
	Term           string     `json:"term"`
	Scope          string     `json:"scope"`
	ScopeRef       string     `json:"scope_ref"`
	Category       string     `json:"category"`
	Definition     string     `json:"definition"`
	Usage          string     `json:"usage"`
	Aliases        []string   `json:"aliases"`
	Domain         string     `json:"domain"`
	Evidence       []Evidence `json:"evidence"`
	CandidateCount int        `json:"candidate_count"`
}

type GraphReader interface {
	CountProjectNodes(ctx context.Context, projectID uuid.UUID) (int, error)
	ListSymbolCandidates(ctx context.Context, projectID uuid.UUID, limit int) ([]Candidate, error)
	ProjectTopology(ctx context.Context, projectID uuid.UUID) (ProjectTopology, error)
}

type ProjectTopology struct {
	Packages []PackageTopology   `json:"packages"`
	Edges    []PackageDependency `json:"edges"`
}

type PackageTopology struct {
	ScopeRef    string `json:"scope_ref"`
	NodeID      string `json:"node_id,omitempty"`
	NodeCount   int    `json:"node_count"`
	FileCount   int    `json:"file_count"`
	SymbolCount int    `json:"symbol_count"`
}

type PackageDependency struct {
	From  string `json:"from"`
	To    string `json:"to"`
	Kind  string `json:"kind"`
	Count int    `json:"count"`
}

type BuildResult struct {
	TermCount              int
	CandidateCount         int
	BucketCount            int
	Provider               string
	DroppedTermCount       int
	DroppedTermReasons     map[string]int
	FallbackBucketCount    int
	FallbackTermCount      int
	FallbackReasons        map[string]int
	ConceptTermCount       int
	SymbolTermCount        int
	SymbolCandidateCount   int
	SymbolModuleCount      int
	SymbolFileCount        int
	SymbolTruncatedCount   int
	SymbolTruncationNotice string
}

type QualityStats struct {
	DroppedTermCount    int
	DroppedTermReasons  map[string]int
	FallbackBucketCount int
	FallbackTermCount   int
	FallbackReasons     map[string]int
}

func (s *QualityStats) AddDrop(reason string) {
	if reason == "" {
		reason = "unknown"
	}
	s.DroppedTermCount++
	if s.DroppedTermReasons == nil {
		s.DroppedTermReasons = map[string]int{}
	}
	s.DroppedTermReasons[reason]++
}

func (s *QualityStats) Merge(other QualityStats) {
	s.DroppedTermCount += other.DroppedTermCount
	if len(other.DroppedTermReasons) == 0 {
	} else {
		if s.DroppedTermReasons == nil {
			s.DroppedTermReasons = map[string]int{}
		}
		for reason, count := range other.DroppedTermReasons {
			s.DroppedTermReasons[reason] += count
		}
	}
	s.FallbackBucketCount += other.FallbackBucketCount
	s.FallbackTermCount += other.FallbackTermCount
	if len(other.FallbackReasons) > 0 {
		if s.FallbackReasons == nil {
			s.FallbackReasons = map[string]int{}
		}
		for reason, count := range other.FallbackReasons {
			s.FallbackReasons[reason] += count
		}
	}
}

func (s *QualityStats) AddFallback(reason string, termCount int) {
	if reason == "" {
		reason = "unknown"
	}
	s.FallbackBucketCount++
	s.FallbackTermCount += termCount
	if s.FallbackReasons == nil {
		s.FallbackReasons = map[string]int{}
	}
	s.FallbackReasons[reason]++
}

type CompletionProvider = generation.CompletionProvider
