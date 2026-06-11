package lexicon

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	_ "embed"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
)

//go:embed prompts/normalize_terms.md
var normalizePromptTemplate string

type Normalizer struct {
	provider    CompletionProvider
	model       string
	bucketLimit int
}

func NewNormalizer(provider CompletionProvider, model string) *Normalizer {
	return &Normalizer{provider: provider, model: model, bucketLimit: DefaultBucketLimit}
}

func (n *Normalizer) ProviderName() string {
	if n == nil || n.provider == nil {
		return "none"
	}
	return n.provider.Name()
}

func (n *Normalizer) Normalize(ctx context.Context, candidates []Candidate) ([]NormalizedTerm, int, error) {
	if len(candidates) == 0 {
		return nil, 0, nil
	}
	if n == nil || n.provider == nil || !n.provider.Available() {
		return nil, 0, fmt.Errorf("lexicon LLM provider is not configured")
	}
	buckets := bucketCandidates(candidates, n.bucketLimit)
	terms := make([]NormalizedTerm, 0, len(candidates))
	for _, bucket := range buckets {
		normalized, err := n.normalizeBucket(ctx, bucket)
		if err != nil {
			return nil, len(buckets), err
		}
		terms = append(terms, normalized...)
	}
	sort.Slice(terms, func(i, j int) bool {
		if terms[i].Scope != terms[j].Scope {
			return terms[i].Scope < terms[j].Scope
		}
		if terms[i].ScopeRef != terms[j].ScopeRef {
			return terms[i].ScopeRef < terms[j].ScopeRef
		}
		return strings.ToLower(terms[i].Term) < strings.ToLower(terms[j].Term)
	})
	return terms, len(buckets), nil
}

func (n *Normalizer) normalizeBucket(ctx context.Context, candidates []Candidate) ([]NormalizedTerm, error) {
	payload, err := json.MarshalIndent(candidates, "", "  ")
	if err != nil {
		return nil, err
	}
	result, err := n.provider.Complete(ctx, generation.CompletionRequest{
		Model:        n.model,
		SystemPrompt: normalizePromptTemplate,
		UserPrompt:   "请归一以下术语候选，只返回 JSON。\n\n" + string(payload),
	})
	if err != nil {
		return nil, fmt.Errorf("lexicon normalization LLM call failed: %w", err)
	}
	terms, err := parseNormalizedTerms(result.Content)
	if err != nil {
		return nil, err
	}
	candidateByTerm := map[string]Candidate{}
	for _, candidate := range candidates {
		candidateByTerm[strings.ToLower(candidate.Term)] = candidate
	}
	out := make([]NormalizedTerm, 0, len(terms))
	for _, term := range terms {
		term.Term = normalizeTerm(term.Term)
		if !validTerm(term.Term) || strings.TrimSpace(term.Definition) == "" {
			continue
		}
		if term.Scope == "" {
			term.Scope = models.LexiconScopeProject
		}
		if term.ScopeRef == "" {
			term.ScopeRef = "project"
		}
		if term.CandidateCount <= 0 {
			term.CandidateCount = 1
		}
		if len(term.Evidence) == 0 {
			if candidate, ok := candidateByTerm[strings.ToLower(term.Term)]; ok {
				term.Evidence = candidate.Evidence
				term.CandidateCount = max(term.CandidateCount, candidate.Frequency)
			}
		}
		term.Aliases = normalizeAliases(term.Aliases)
		out = append(out, term)
	}
	return out, nil
}

func parseNormalizedTerms(content string) ([]NormalizedTerm, error) {
	raw := strings.TrimSpace(content)
	raw = strings.TrimPrefix(raw, "```json")
	raw = strings.TrimPrefix(raw, "```")
	raw = strings.TrimSuffix(raw, "```")
	raw = strings.TrimSpace(raw)
	var object struct {
		Terms []NormalizedTerm `json:"terms"`
	}
	if err := json.Unmarshal([]byte(raw), &object); err == nil && object.Terms != nil {
		return object.Terms, nil
	}
	var array []NormalizedTerm
	if err := json.Unmarshal([]byte(raw), &array); err != nil {
		return nil, fmt.Errorf("parse lexicon normalization response: %w", err)
	}
	return array, nil
}

func bucketCandidates(candidates []Candidate, bucketLimit int) [][]Candidate {
	if bucketLimit <= 0 {
		bucketLimit = DefaultBucketLimit
	}
	grouped := make(map[string][]Candidate)
	for _, candidate := range candidates {
		key := candidate.Scope + "\x00" + candidate.ScopeRef
		grouped[key] = append(grouped[key], candidate)
	}
	keys := make([]string, 0, len(grouped))
	for key := range grouped {
		keys = append(keys, key)
	}
	sort.Strings(keys)

	var buckets [][]Candidate
	for _, key := range keys {
		group := grouped[key]
		sort.Slice(group, func(i, j int) bool {
			if group[i].Frequency != group[j].Frequency {
				return group[i].Frequency > group[j].Frequency
			}
			return strings.ToLower(group[i].Term) < strings.ToLower(group[j].Term)
		})
		for start := 0; start < len(group); start += bucketLimit {
			end := start + bucketLimit
			if end > len(group) {
				end = len(group)
			}
			buckets = append(buckets, group[start:end])
		}
	}
	return buckets
}

func normalizeAliases(aliases []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(aliases))
	for _, alias := range aliases {
		alias = normalizeTerm(alias)
		if alias == "" || seen[strings.ToLower(alias)] {
			continue
		}
		seen[strings.ToLower(alias)] = true
		out = append(out, alias)
	}
	sort.Slice(out, func(i, j int) bool {
		return strings.ToLower(out[i]) < strings.ToLower(out[j])
	})
	return out
}
