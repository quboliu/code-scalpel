package lexicon

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"path"
	"sort"
	"strings"
	"time"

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
	defaultNormalizationBucketTimeout     = 30 * time.Second
	defaultNormalizationLLMBucketLimit    = 4
	moduleFallbackTermLimit               = 240
	projectFallbackTermLimit              = 80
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

type lexiconFallbackError struct {
	reason string
	err    error
}

func (e *lexiconFallbackError) Error() string {
	if e == nil || e.err == nil {
		return "lexicon normalization fallback"
	}
	return e.err.Error()
}

func (e *lexiconFallbackError) Unwrap() error {
	if e == nil {
		return nil
	}
	return e.err
}

type Normalizer struct {
	provider       CompletionProvider
	model          string
	bucketLimit    int
	bucketTimeout  time.Duration
	llmBucketLimit int
}

type normalizeOptions struct {
	projectLevel      bool
	fallbackTermLimit int
}

func NewNormalizer(provider CompletionProvider, model string) *Normalizer {
	return &Normalizer{
		provider:       provider,
		model:          model,
		bucketLimit:    DefaultBucketLimit,
		bucketTimeout:  defaultNormalizationBucketTimeout,
		llmBucketLimit: defaultNormalizationLLMBucketLimit,
	}
}

func (n *Normalizer) ProviderName() string {
	if n == nil || n.provider == nil {
		return "none"
	}
	return n.provider.Name()
}

func (n *Normalizer) Normalize(ctx context.Context, candidates []Candidate) ([]NormalizedTerm, int, QualityStats, error) {
	return n.normalize(ctx, candidates, normalizeOptions{fallbackTermLimit: moduleFallbackTermLimit})
}

func (n *Normalizer) NormalizeProject(ctx context.Context, candidates []Candidate) ([]NormalizedTerm, int, QualityStats, error) {
	return n.normalize(ctx, candidates, normalizeOptions{projectLevel: true, fallbackTermLimit: projectFallbackTermLimit})
}

func (n *Normalizer) normalize(ctx context.Context, candidates []Candidate, options normalizeOptions) ([]NormalizedTerm, int, QualityStats, error) {
	if len(candidates) == 0 {
		return nil, 0, QualityStats{}, nil
	}
	bucketLimit := DefaultBucketLimit
	llmBucketBudget := defaultNormalizationLLMBucketLimit
	if n != nil {
		bucketLimit = n.bucketLimit
		if n.llmBucketLimit > 0 {
			llmBucketBudget = n.llmBucketLimit
		}
	}
	fallbackBudget := options.fallbackTermLimit
	if fallbackBudget <= 0 {
		if options.projectLevel {
			fallbackBudget = projectFallbackTermLimit
		} else {
			fallbackBudget = moduleFallbackTermLimit
		}
	}
	buckets := bucketCandidates(candidates, safeBucketLimit(bucketLimit))
	terms := make([]NormalizedTerm, 0, len(candidates))
	bucketCount := 0
	var quality QualityStats
	for _, bucket := range buckets {
		normalized, processed, stats, err := n.normalizeBucketWithSplit(ctx, bucket, options, &fallbackBudget, &llmBucketBudget)
		bucketCount += processed
		if err != nil {
			return nil, bucketCount, quality, err
		}
		quality.Merge(stats)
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
	return terms, bucketCount, quality, nil
}

func (n *Normalizer) normalizeBucketWithSplit(ctx context.Context, candidates []Candidate, options normalizeOptions, fallbackBudget *int, llmBucketBudget *int) ([]NormalizedTerm, int, QualityStats, error) {
	if err := ctx.Err(); err != nil {
		return nil, 1, QualityStats{}, err
	}
	if !n.providerAvailable() {
		terms, stats := deterministicNormalizedTerms(candidates, options, fallbackBudget)
		stats.AddFallback("provider_unavailable", len(terms))
		return terms, 1, stats, nil
	}
	if llmBucketBudget != nil {
		if *llmBucketBudget <= 0 {
			terms, stats := deterministicNormalizedTerms(candidates, options, fallbackBudget)
			stats.AddFallback("llm_bucket_budget_exhausted", len(terms))
			return terms, 1, stats, nil
		}
		*llmBucketBudget--
	}
	terms, stats, err := n.normalizeBucket(ctx, candidates, options)
	if err == nil {
		return terms, 1, stats, nil
	}
	if ctx.Err() != nil {
		return nil, 1, QualityStats{}, err
	}
	if isTruncatedLexiconParseError(err) && len(candidates) > 1 {
		mid := len(candidates) / 2
		left, leftCount, leftStats, leftErr := n.normalizeBucketWithSplit(ctx, candidates[:mid], options, fallbackBudget, llmBucketBudget)
		if leftErr != nil {
			return nil, 1 + leftCount, leftStats, leftErr
		}
		right, rightCount, rightStats, rightErr := n.normalizeBucketWithSplit(ctx, candidates[mid:], options, fallbackBudget, llmBucketBudget)
		if rightErr != nil {
			leftStats.Merge(rightStats)
			return nil, 1 + leftCount + rightCount, leftStats, rightErr
		}
		leftStats.Merge(rightStats)
		return append(left, right...), 1 + leftCount + rightCount, leftStats, nil
	}
	if shouldFallbackLexiconNormalizationError(err) {
		terms, stats := deterministicNormalizedTerms(candidates, options, fallbackBudget)
		stats.AddFallback(lexiconFallbackReason(err), len(terms))
		return terms, 1, stats, nil
	}
	return nil, 1, QualityStats{}, err
}

func (n *Normalizer) normalizeBucket(ctx context.Context, candidates []Candidate, options normalizeOptions) ([]NormalizedTerm, QualityStats, error) {
	payload, err := json.MarshalIndent(candidates, "", "  ")
	if err != nil {
		return nil, QualityStats{}, err
	}
	userPrompt := "请归一以下术语候选，只返回 JSON。\n\n" + string(payload)
	if options.projectLevel {
		userPrompt = "请归一以下项目级术语候选，只返回 JSON。输入由三类材料组成：graph_topology 为包级拓扑事实，module_concept 为本轮已蒸馏模块级概念，source_readme 仅为补充背景。项目级词条必须从结构事实归纳架构风格、贯穿性方法论、核心领域概念；禁止引用输入之外的路径或实体。\n\n" + string(payload)
	}
	callCtx := ctx
	cancel := func() {}
	if n != nil && n.bucketTimeout > 0 {
		callCtx, cancel = context.WithTimeout(ctx, n.bucketTimeout)
	}
	defer cancel()
	result, err := n.provider.Complete(callCtx, generation.CompletionRequest{
		Model:        n.model,
		SystemPrompt: normalizePromptTemplate,
		UserPrompt:   userPrompt,
		MaxTokens:    estimateNormalizationMaxTokens(len(candidates)),
	})
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) && callCtx.Err() == context.DeadlineExceeded && ctx.Err() == nil {
			return nil, QualityStats{}, &lexiconFallbackError{reason: "llm_timeout", err: fmt.Errorf("lexicon normalization LLM bucket timed out: %w", err)}
		}
		return nil, QualityStats{}, fmt.Errorf("lexicon normalization LLM call failed: %w", err)
	}
	if result == nil {
		return nil, QualityStats{}, fmt.Errorf("lexicon normalization LLM call failed: empty result")
	}
	terms, err := parseNormalizedTerms(result.Content)
	if err != nil {
		return nil, QualityStats{}, err
	}
	candidateByTerm := map[string]Candidate{}
	for i := range candidates {
		candidate := candidates[i]
		candidateByTerm[strings.ToLower(candidate.Term)] = candidate
	}
	anchors := newCandidateEvidenceIndex(candidates)
	structuralAnchors := newProjectStructuralEvidenceIndex(candidates)
	out := make([]NormalizedTerm, 0, len(terms))
	var quality QualityStats
	for i := range terms {
		term := terms[i]
		term.Term = normalizeTerm(term.Term)
		term.Definition = strings.TrimSpace(term.Definition)
		term.Usage = strings.TrimSpace(term.Usage)
		if !validTerm(term.Term) || term.Definition == "" {
			continue
		}
		category, ok := normalizeCategory(term.Category)
		if !ok {
			quality.AddDrop("invalid_category")
			continue
		}
		term.Category = category
		if term.Usage == "" {
			quality.AddDrop("missing_usage")
			continue
		}
		term.Evidence = normalizeTermEvidence(term.Evidence)
		if len(term.Evidence) == 0 {
			quality.AddDrop("empty_evidence")
			continue
		}
		if !anchors.matchesAny(term.Evidence) {
			quality.AddDrop("unanchored_evidence")
			continue
		}
		if options.projectLevel {
			term.Scope = models.LexiconScopeProject
			term.ScopeRef = "project"
			if !structuralAnchors.matchesAnyWithSource(term.Evidence) {
				quality.AddDrop("missing_project_structural_evidence")
				continue
			}
		}
		if term.Scope == "" {
			term.Scope = models.LexiconScopeProject
		}
		if term.ScopeRef == "" {
			term.ScopeRef = "project"
		}
		term.ScopeRef = normalizeScopeRef(term.ScopeRef)
		if term.Scope == models.LexiconScopeModule {
			if file := firstProjectEvidenceFile(term.Evidence); file != "" {
				dir := path.Dir(file)
				if dir == "." || dir == "/" {
					dir = "project"
				}
				term.ScopeRef = dir
			}
		}
		if term.CandidateCount <= 0 {
			term.CandidateCount = 1
		}
		if candidate, ok := candidateByTerm[strings.ToLower(term.Term)]; ok {
			term.CandidateCount = max(term.CandidateCount, candidate.Frequency)
		}
		term.Domain = normalizeDomain(term.Domain, term.Term, candidateByTerm)
		term.Aliases = normalizeAliases(term.Aliases)
		out = append(out, term)
	}
	return out, quality, nil
}

func (n *Normalizer) providerAvailable() bool {
	return n != nil && n.provider != nil && n.provider.Available()
}

func deterministicNormalizedTerms(candidates []Candidate, options normalizeOptions, fallbackBudget *int) ([]NormalizedTerm, QualityStats) {
	candidateByTerm := map[string]Candidate{}
	for i := range candidates {
		candidate := candidates[i]
		term := normalizeTerm(candidate.Term)
		if term == "" {
			continue
		}
		candidateByTerm[strings.ToLower(term)] = candidate
	}

	termsByKey := map[string]*NormalizedTerm{}
	order := []string{}
	var quality QualityStats
	structuralAnchors := newProjectStructuralEvidenceIndex(candidates)
	for i := range candidates {
		candidate := candidates[i]
		term := normalizeTerm(candidate.Term)
		if !validTerm(term) {
			quality.AddDrop("deterministic_invalid_term")
			continue
		}
		evidence := normalizeTermEvidence(candidate.Evidence)
		if len(evidence) == 0 {
			quality.AddDrop("deterministic_empty_evidence")
			continue
		}
		if options.projectLevel && !structuralAnchors.matchesAnyWithSource(evidence) {
			quality.AddDrop("missing_project_structural_evidence")
			continue
		}

		scope, scopeRef := deterministicTermScope(candidate, evidence, options)
		category := deterministicCategory(candidate)
		definition := strings.TrimSpace(candidate.Definition)
		if definition == "" {
			definition = deterministicDefinition(term, candidate, scopeRef)
		}
		usage := strings.TrimSpace(candidate.Usage)
		if usage == "" {
			usage = deterministicUsage(term, category, scope, scopeRef, evidence)
		}
		key := scope + "\x00" + scopeRef + "\x00" + strings.ToLower(term)
		if existing := termsByKey[key]; existing != nil {
			existing.CandidateCount += max(1, candidate.Frequency)
			existing.Evidence = mergeEvidence(existing.Evidence, evidence)
			continue
		}
		normalized := &NormalizedTerm{
			Term:           term,
			Scope:          scope,
			ScopeRef:       scopeRef,
			Category:       category,
			Definition:     definition,
			Usage:          usage,
			Domain:         normalizeDomain(candidate.DomainHint, term, candidateByTerm),
			Evidence:       evidence,
			CandidateCount: max(1, candidate.Frequency),
		}
		termsByKey[key] = normalized
		order = append(order, key)
	}

	sort.Strings(order)
	limit := len(order)
	if fallbackBudget != nil {
		if *fallbackBudget < limit {
			limit = max(0, *fallbackBudget)
			for i := limit; i < len(order); i++ {
				quality.AddDrop("deterministic_fallback_term_limit")
			}
		}
		*fallbackBudget -= limit
	}
	out := make([]NormalizedTerm, 0, limit)
	for _, key := range order[:limit] {
		out = append(out, *termsByKey[key])
	}
	return out, quality
}

func deterministicTermScope(candidate Candidate, evidence []Evidence, options normalizeOptions) (string, string) {
	if options.projectLevel {
		return models.LexiconScopeProject, "project"
	}
	scope := strings.TrimSpace(candidate.Scope)
	switch scope {
	case models.LexiconScopeProject, models.LexiconScopeModule, models.LexiconScopeFile:
	default:
		scope = models.LexiconScopeProject
	}
	scopeRef := normalizeScopeRef(candidate.ScopeRef)
	if scope == models.LexiconScopeFile && (scopeRef == "" || scopeRef == "project") {
		if file := firstProjectEvidenceFile(evidence); file != "" {
			scopeRef = file
		}
	}
	if scope == models.LexiconScopeModule {
		if file := firstProjectEvidenceFile(evidence); file != "" {
			dir := path.Dir(file)
			if dir == "." || dir == "/" {
				dir = "project"
			}
			scopeRef = dir
		}
	}
	if scopeRef == "" || scopeRef == "." || scopeRef == "/" {
		scopeRef = "project"
	}
	return scope, scopeRef
}

func deterministicCategory(candidate Candidate) string {
	if category, ok := normalizeCategory(candidate.Category); ok {
		return category
	}
	kind := strings.ToLower(strings.TrimSpace(candidate.Kind))
	switch {
	case strings.Contains(kind, "topology"), strings.Contains(kind, "dependency"), strings.Contains(kind, "edge"), strings.Contains(kind, "pattern"):
		return models.LexiconCategoryPattern
	case strings.Contains(kind, "methodology"):
		return models.LexiconCategoryMethodology
	case strings.Contains(kind, "function"), strings.Contains(kind, "method"), strings.Contains(kind, "procedure"), strings.Contains(kind, "operation"):
		return models.LexiconCategoryMethod
	case strings.Contains(kind, "state"), strings.Contains(kind, "status"):
		return models.LexiconCategoryState
	default:
		return models.LexiconCategoryConcept
	}
}

func deterministicDefinition(term string, candidate Candidate, scopeRef string) string {
	kind := strings.TrimSpace(candidate.Kind)
	if kind == "" {
		kind = "concept"
	}
	if scopeRef == "" {
		scopeRef = "project"
	}
	return fmt.Sprintf("%s is a %s term extracted from project evidence in %s.", term, kind, scopeRef)
}

func deterministicUsage(term, category, scope, scopeRef string, evidence []Evidence) string {
	anchor := firstEvidenceAnchor(evidence)
	if anchor == "" {
		anchor = scopeRef
	}
	return fmt.Sprintf("Use %s as a graph-grounded %s term when navigating %s scope %s; primary evidence: %s.", term, category, scope, scopeRef, anchor)
}

func firstEvidenceAnchor(evidence []Evidence) string {
	for _, ev := range evidence {
		if ev.NodeID != "" {
			return ev.NodeID
		}
		if ev.File != "" && ev.Anchor != "" {
			return ev.File + "#" + ev.Anchor
		}
		if ev.File != "" {
			return ev.File
		}
		if ev.Anchor != "" {
			return ev.Anchor
		}
	}
	return ""
}

func mergeEvidence(left, right []Evidence) []Evidence {
	seen := map[string]bool{}
	out := make([]Evidence, 0, len(left)+len(right))
	for _, evidence := range [][]Evidence{left, right} {
		for _, ev := range evidence {
			key := fmt.Sprintf("%s\x00%s\x00%s\x00%d\x00%d\x00%s", ev.Source, ev.NodeID, ev.File, ev.StartLine, ev.EndLine, ev.Anchor)
			if seen[key] {
				continue
			}
			seen[key] = true
			out = append(out, ev)
		}
	}
	return out
}

func shouldFallbackLexiconNormalizationError(err error) bool {
	if err == nil {
		return false
	}
	var parseErr *lexiconParseError
	if errors.As(err, &parseErr) {
		return true
	}
	var fallbackErr *lexiconFallbackError
	return errors.As(err, &fallbackErr)
}

func lexiconFallbackReason(err error) string {
	var fallbackErr *lexiconFallbackError
	if errors.As(err, &fallbackErr) && fallbackErr.reason != "" {
		return fallbackErr.reason
	}
	var parseErr *lexiconParseError
	if errors.As(err, &parseErr) {
		switch parseErr.kind {
		case lexiconParseEmpty:
			return "llm_parse_empty"
		case lexiconParseNonJSON:
			return "llm_parse_non_json"
		case lexiconParseTruncated:
			return "llm_parse_truncated"
		}
	}
	return "unknown"
}

type candidateEvidenceIndex struct {
	nodeIDs map[string]bool
	files   map[string]bool
	anchors map[string]bool
	sources map[string]bool
}

func newCandidateEvidenceIndex(candidates []Candidate) candidateEvidenceIndex {
	index := candidateEvidenceIndex{
		nodeIDs: map[string]bool{},
		files:   map[string]bool{},
		anchors: map[string]bool{},
		sources: map[string]bool{},
	}
	for i := range candidates {
		candidate := candidates[i]
		index.anchors[strings.ToLower(normalizeTerm(candidate.Term))] = true
		for _, ev := range candidate.Evidence {
			if ev.NodeID != "" {
				index.nodeIDs[ev.NodeID] = true
			}
			if file := normalizeProjectPath(ev.File); file != "" {
				index.files[file] = true
			}
			if ev.Anchor != "" {
				index.anchors[strings.ToLower(normalizeTerm(ev.Anchor))] = true
			}
			if ev.Source != "" {
				index.sources[ev.Source] = true
			}
		}
	}
	return index
}

func newProjectStructuralEvidenceIndex(candidates []Candidate) candidateEvidenceIndex {
	index := candidateEvidenceIndex{
		nodeIDs: map[string]bool{},
		files:   map[string]bool{},
		anchors: map[string]bool{},
		sources: map[string]bool{},
	}
	for i := range candidates {
		candidate := candidates[i]
		structural := false
		for _, ev := range candidate.Evidence {
			if ev.Source == "graph_topology" || ev.Source == "module_concept" {
				structural = true
				break
			}
		}
		if !structural {
			continue
		}
		index.anchors[strings.ToLower(normalizeTerm(candidate.Term))] = true
		for _, ev := range candidate.Evidence {
			if ev.Source != "graph_topology" && ev.Source != "module_concept" {
				continue
			}
			if ev.NodeID != "" {
				index.nodeIDs[ev.NodeID] = true
			}
			if file := normalizeProjectPath(ev.File); file != "" {
				index.files[file] = true
			}
			if ev.Anchor != "" {
				index.anchors[strings.ToLower(normalizeTerm(ev.Anchor))] = true
			}
			index.sources[ev.Source] = true
		}
	}
	return index
}

func (i candidateEvidenceIndex) matchesAny(evidence []Evidence) bool {
	for _, ev := range evidence {
		if ev.NodeID != "" && i.nodeIDs[ev.NodeID] {
			return true
		}
		file := normalizeProjectPath(ev.File)
		anchor := strings.ToLower(normalizeTerm(ev.Anchor))
		if file != "" && i.files[file] {
			if anchor == "" || i.anchors[anchor] {
				return true
			}
		}
		if anchor != "" && i.anchors[anchor] {
			return true
		}
	}
	return false
}

func (i candidateEvidenceIndex) matchesAnyWithSource(evidence []Evidence) bool {
	for _, ev := range evidence {
		if ev.Source == "" || !i.sources[ev.Source] {
			continue
		}
		if ev.NodeID != "" && i.nodeIDs[ev.NodeID] {
			return true
		}
		file := normalizeProjectPath(ev.File)
		anchor := strings.ToLower(normalizeTerm(ev.Anchor))
		if file != "" && i.files[file] {
			if anchor == "" || i.anchors[anchor] {
				return true
			}
		}
		if anchor != "" && i.anchors[anchor] {
			return true
		}
	}
	return false
}

func normalizeTermEvidence(evidence []Evidence) []Evidence {
	out := make([]Evidence, 0, len(evidence))
	for _, ev := range evidence {
		ev.Source = strings.TrimSpace(ev.Source)
		if ev.Source == "readme" {
			ev.Source = "source_readme"
		}
		ev.NodeID = strings.TrimSpace(ev.NodeID)
		ev.File = normalizeProjectPath(ev.File)
		ev.Anchor = normalizeTerm(ev.Anchor)
		if ev.Source == "" && ev.NodeID == "" && ev.File == "" && ev.Anchor == "" {
			continue
		}
		out = append(out, ev)
	}
	return out
}

func normalizeDomain(domain string, term string, candidates map[string]Candidate) string {
	domain = strings.TrimSpace(strings.ToLower(domain))
	if domain == "" || domain == "readme" || domain == "readme_term" {
		if candidate, ok := candidates[strings.ToLower(term)]; ok && candidate.DomainHint != "" && candidate.DomainHint != "readme" {
			return strings.TrimSpace(strings.ToLower(candidate.DomainHint))
		}
		return "project"
	}
	return domain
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
	for i := range candidates {
		candidate := candidates[i]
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

func normalizeCategory(category string) (string, bool) {
	category = strings.TrimSpace(strings.ToLower(category))
	switch category {
	case models.LexiconCategoryConcept,
		models.LexiconCategoryMethod,
		models.LexiconCategoryState,
		models.LexiconCategoryMethodology,
		models.LexiconCategoryPattern:
		return category, true
	default:
		return "", false
	}
}
