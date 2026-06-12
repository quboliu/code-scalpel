package lexicon

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"

	_ "embed"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
)

//go:embed prompts/normalize_terms.md
var normalizePromptTemplate string

const (
	normalizationMinOutputTokens          = 1200
	normalizationMaxOutputTokens          = 12000
	normalizationBaseOutputTokens         = 800
	normalizationPerCandidateOutputTokens = 160
)

type lexiconParseErrorKind string

const (
	lexiconParseEmpty     lexiconParseErrorKind = "空响应"
	lexiconParseNonJSON   lexiconParseErrorKind = "非 JSON"
	lexiconParseTruncated lexiconParseErrorKind = "截断 JSON"
)

type lexiconParseError struct {
	kind lexiconParseErrorKind
	raw  string
	err  error
}

func (e *lexiconParseError) Error() string {
	msg := fmt.Sprintf("parse lexicon normalization response: %s response_len=%d response_head=%q", e.kind, len(strings.TrimSpace(e.raw)), summarizeResponseHead(e.raw, 200))
	if e.err != nil {
		msg += ": " + e.err.Error()
	}
	return msg
}

func (e *lexiconParseError) Unwrap() error {
	return e.err
}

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
	buckets := bucketCandidates(candidates, safeBucketLimit(n.bucketLimit))
	terms := make([]NormalizedTerm, 0, len(candidates))
	bucketCount := 0
	for _, bucket := range buckets {
		normalized, processed, err := n.normalizeBucketWithSplit(ctx, bucket)
		bucketCount += processed
		if err != nil {
			return nil, bucketCount, err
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
	return terms, bucketCount, nil
}

func (n *Normalizer) normalizeBucketWithSplit(ctx context.Context, candidates []Candidate) ([]NormalizedTerm, int, error) {
	terms, err := n.normalizeBucket(ctx, candidates)
	if err == nil {
		return terms, 1, nil
	}
	if len(candidates) <= 1 || !isTruncatedLexiconParseError(err) {
		return nil, 1, err
	}
	mid := len(candidates) / 2
	left, leftCount, leftErr := n.normalizeBucketWithSplit(ctx, candidates[:mid])
	if leftErr != nil {
		return nil, 1 + leftCount, leftErr
	}
	right, rightCount, rightErr := n.normalizeBucketWithSplit(ctx, candidates[mid:])
	if rightErr != nil {
		return nil, 1 + leftCount + rightCount, rightErr
	}
	return append(left, right...), 1 + leftCount + rightCount, nil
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
		MaxTokens:    estimateNormalizationMaxTokens(len(candidates)),
	})
	if err != nil {
		return nil, fmt.Errorf("lexicon normalization LLM call failed: %w", err)
	}
	if result == nil {
		return nil, fmt.Errorf("lexicon normalization LLM call failed: empty result")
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
	if raw == "" {
		return nil, &lexiconParseError{kind: lexiconParseEmpty, raw: raw}
	}
	raw = stripMarkdownFence(raw)
	jsonTexts, sawTruncated := extractJSONCandidates(raw)
	if len(jsonTexts) == 0 {
		if sawTruncated {
			return nil, &lexiconParseError{kind: lexiconParseTruncated, raw: raw, err: fmt.Errorf("JSON value did not close")}
		}
		return nil, &lexiconParseError{kind: lexiconParseNonJSON, raw: raw}
	}

	var lastErr error
	for _, jsonText := range jsonTexts {
		terms, err := unmarshalNormalizedTermsJSON(jsonText)
		if err == nil {
			return terms, nil
		}
		lastErr = err
		if isUnexpectedJSONEnd(err) {
			return nil, &lexiconParseError{kind: lexiconParseTruncated, raw: raw, err: err}
		}
	}
	if sawTruncated {
		return nil, &lexiconParseError{kind: lexiconParseTruncated, raw: raw, err: fmt.Errorf("JSON value did not close")}
	}
	return nil, &lexiconParseError{kind: lexiconParseNonJSON, raw: raw, err: lastErr}
}

func unmarshalNormalizedTermsJSON(jsonText string) ([]NormalizedTerm, error) {
	var object struct {
		Terms []NormalizedTerm `json:"terms"`
	}
	if err := json.Unmarshal([]byte(jsonText), &object); err == nil && object.Terms != nil {
		return object.Terms, nil
	} else if err != nil {
		return nil, err
	}
	var array []NormalizedTerm
	if err := json.Unmarshal([]byte(jsonText), &array); err != nil {
		return nil, err
	}
	return array, nil
}

func stripMarkdownFence(raw string) string {
	raw = strings.TrimSpace(raw)
	if !strings.HasPrefix(raw, "```") {
		return raw
	}
	lineEnd := strings.IndexByte(raw, '\n')
	if lineEnd < 0 {
		return raw
	}
	body := raw[lineEnd+1:]
	if end := strings.LastIndex(body, "```"); end >= 0 {
		body = body[:end]
	}
	return strings.TrimSpace(body)
}

func extractJSONCandidates(raw string) ([]string, bool) {
	candidates := []string{}
	sawTruncated := false
	for i := 0; i < len(raw); i++ {
		if raw[i] == '{' || raw[i] == '[' {
			text, end, ok, truncated := scanJSONValue(raw, i)
			if ok {
				candidates = append(candidates, text)
				i = end - 1
				continue
			}
			if truncated {
				sawTruncated = true
			}
		}
	}
	return candidates, sawTruncated
}

func scanJSONValue(raw string, start int) (string, int, bool, bool) {
	stack := make([]byte, 0, 8)
	inString := false
	escaped := false
	for i := start; i < len(raw); i++ {
		ch := raw[i]
		if inString {
			if escaped {
				escaped = false
				continue
			}
			switch ch {
			case '\\':
				escaped = true
			case '"':
				inString = false
			}
			continue
		}
		switch ch {
		case '"':
			inString = true
		case '{', '[':
			stack = append(stack, ch)
		case '}', ']':
			if len(stack) == 0 || !jsonBracketMatches(stack[len(stack)-1], ch) {
				return "", i + 1, false, false
			}
			stack = stack[:len(stack)-1]
			if len(stack) == 0 {
				return raw[start : i+1], i + 1, true, false
			}
		}
	}
	return "", len(raw), false, true
}

func jsonBracketMatches(open, close byte) bool {
	return (open == '{' && close == '}') || (open == '[' && close == ']')
}

func isUnexpectedJSONEnd(err error) bool {
	if err == nil {
		return false
	}
	msg := err.Error()
	return strings.Contains(msg, "unexpected end of JSON input") || strings.Contains(msg, "unexpected EOF")
}

func isTruncatedLexiconParseError(err error) bool {
	var parseErr *lexiconParseError
	return errors.As(err, &parseErr) && parseErr.kind == lexiconParseTruncated
}

func summarizeResponseHead(raw string, limit int) string {
	raw = strings.TrimSpace(raw)
	runes := []rune(raw)
	if len(runes) > limit {
		runes = runes[:limit]
	}
	return strings.Join(strings.Fields(string(runes)), " ")
}

func estimateNormalizationMaxTokens(candidateCount int) int {
	if candidateCount <= 0 {
		return normalizationMinOutputTokens
	}
	tokens := normalizationBaseOutputTokens + candidateCount*normalizationPerCandidateOutputTokens
	if tokens < normalizationMinOutputTokens {
		return normalizationMinOutputTokens
	}
	if tokens > normalizationMaxOutputTokens {
		return normalizationMaxOutputTokens
	}
	return tokens
}

func safeBucketLimit(bucketLimit int) int {
	if bucketLimit <= 0 {
		bucketLimit = DefaultBucketLimit
	}
	maxByBudget := (normalizationMaxOutputTokens - normalizationBaseOutputTokens) / normalizationPerCandidateOutputTokens
	if maxByBudget < 1 {
		maxByBudget = 1
	}
	if bucketLimit > maxByBudget {
		return maxByBudget
	}
	return bucketLimit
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
