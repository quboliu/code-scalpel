package lexicon

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	tokenPattern = regexp.MustCompile(`[A-Za-z][A-Za-z0-9_./:-]{2,79}`)
	stopTerms    = map[string]bool{
		"readme": true, "license": true, "copyright": true, "package": true,
		"module": true, "function": true, "method": true, "class": true,
		"struct": true, "interface": true, "project": true, "source": true,
		"code": true, "file": true, "type": true, "value": true,
	}
)

const (
	sourceReadmeMaxBytes = 64 * 1024
	sourceDocsMaxFiles   = 8
	spaceDocMaxFiles     = 20
)

type Extractor struct {
	db          *gorm.DB
	graph       GraphReader
	limit       int
	sourceFiles SourceFileProvider
}

func NewExtractor(db *gorm.DB, graph GraphReader) *Extractor {
	return &Extractor{db: db, graph: graph, limit: DefaultCandidateLimit}
}

func (e *Extractor) WithSourceFileProvider(provider SourceFileProvider) *Extractor {
	e.sourceFiles = provider
	return e
}

func (e *Extractor) Extract(ctx context.Context, projectID uuid.UUID) ([]Candidate, error) {
	limit := e.limit
	if limit <= 0 {
		limit = DefaultCandidateLimit
	}
	if e.graph == nil {
		return nil, fmt.Errorf("lexicon graph is not configured")
	}
	merged := make(map[string]Candidate)
	boundary := loadProjectBoundary(ctx, e.db, projectID)

	graphNodeCount, err := e.graph.CountProjectNodes(ctx, projectID)
	if err != nil {
		return nil, err
	}
	graphCandidates, err := e.graph.ListSymbolCandidates(ctx, projectID, limit)
	if err != nil {
		return nil, err
	}
	if boundary.RootModule == "" {
		boundary = inferBoundaryFromCandidates(graphCandidates)
	}
	for i := range graphCandidates {
		candidate := graphCandidates[i]
		normalized, ok := normalizeCandidateForBoundary(candidate, boundary)
		if ok {
			addCandidate(merged, normalized)
		}
	}

	if e.sourceFiles != nil {
		readmeCandidates, err := e.extractSourceReadmeTerms(ctx, projectID, limit)
		if err != nil {
			return nil, err
		}
		for i := range readmeCandidates {
			candidate := readmeCandidates[i]
			normalized, ok := normalizeCandidateForBoundary(candidate, boundary)
			if ok {
				addCandidate(merged, normalized)
			}
		}
	}

	if e.db != nil {
		readmeCandidates, err := e.extractSpaceDocTerms(ctx, projectID, limit)
		if err != nil {
			return nil, err
		}
		for i := range readmeCandidates {
			candidate := readmeCandidates[i]
			normalized, ok := normalizeCandidateForBoundary(candidate, boundary)
			if ok {
				addCandidate(merged, normalized)
			}
		}
	}

	result := make([]Candidate, 0, len(merged))
	for i := range merged {
		candidate := merged[i]
		if !validTerm(candidate.Term) {
			continue
		}
		if candidate.Frequency <= 0 {
			candidate.Frequency = len(candidate.Evidence)
		}
		result = append(result, candidate)
	}
	sort.Slice(result, compareCandidates(result))
	if len(result) > limit {
		result = result[:limit]
	}
	if len(result) == 0 && graphNodeCount > 0 {
		return nil, fmt.Errorf("lexicon candidate extraction returned zero candidates for non-empty graph: graph_nodes=%d candidates=0; check lexicon filters or graph query", graphNodeCount)
	}
	return result, nil
}

func (e *Extractor) ExtractModuleConceptCandidates(ctx context.Context, projectID uuid.UUID) ([]Candidate, error) {
	limit := e.limit
	if limit <= 0 {
		limit = DefaultCandidateLimit
	}
	if e.graph == nil {
		return nil, fmt.Errorf("lexicon graph is not configured")
	}
	boundary := loadProjectBoundary(ctx, e.db, projectID)
	graphNodeCount, err := e.graph.CountProjectNodes(ctx, projectID)
	if err != nil {
		return nil, err
	}
	graphCandidates, err := e.graph.ListSymbolCandidates(ctx, projectID, limit)
	if err != nil {
		return nil, err
	}
	if boundary.RootModule == "" {
		boundary = inferBoundaryFromCandidates(graphCandidates)
	}
	merged := make(map[string]Candidate)
	for i := range graphCandidates {
		candidate := graphCandidates[i]
		normalized, ok := normalizeCandidateForBoundary(candidate, boundary)
		if !ok || normalized.Scope == models.LexiconScopeProject {
			continue
		}
		addCandidate(merged, normalized)
	}
	result := sortedValidCandidates(merged, limit)
	if len(result) == 0 && graphNodeCount > 0 {
		return nil, fmt.Errorf("lexicon candidate extraction returned zero candidates for non-empty graph: graph_nodes=%d candidates=0; check lexicon filters or graph query", graphNodeCount)
	}
	return result, nil
}

func (e *Extractor) BuildProjectConceptCandidates(ctx context.Context, projectID uuid.UUID, moduleTerms []NormalizedTerm) ([]Candidate, error) {
	if e.graph == nil {
		return nil, fmt.Errorf("lexicon graph is not configured")
	}
	topology, err := e.graph.ProjectTopology(ctx, projectID)
	if err != nil {
		return nil, err
	}
	merged := make(map[string]Candidate)
	topoCandidates := topologyCandidates(topology)
	for i := range topoCandidates {
		candidate := topoCandidates[i]
		addCandidate(merged, candidate)
	}
	moduleCandidates := moduleConceptCandidates(moduleTerms)
	for i := range moduleCandidates {
		candidate := moduleCandidates[i]
		addCandidate(merged, candidate)
	}
	if e.sourceFiles != nil && len(merged) > 0 {
		readmeCandidates, err := e.extractSourceReadmeTerms(ctx, projectID, e.limit)
		if err != nil {
			return nil, err
		}
		for i := range readmeCandidates {
			candidate := readmeCandidates[i]
			candidate.Kind = "source_readme_background"
			candidate.DomainHint = "project"
			candidate.Usage = "补充背景：源码 README 中出现的项目叙述，只能辅助理解，不能作为项目级术语主锚。"
			for i := range candidate.Evidence {
				candidate.Evidence[i].Source = "source_readme"
			}
			addCandidate(merged, candidate)
		}
	}
	return sortedValidCandidates(merged, e.limit), nil
}

func (e *Extractor) ExtractSymbols(ctx context.Context, projectID uuid.UUID) ([]Candidate, error) {
	if e.graph == nil {
		return nil, fmt.Errorf("lexicon graph is not configured")
	}
	graphCandidates, err := e.graph.ListSymbolCandidates(ctx, projectID, 0)
	if err != nil {
		return nil, err
	}
	boundary := loadProjectBoundary(ctx, e.db, projectID)
	if boundary.RootModule == "" {
		boundary = inferBoundaryFromCandidates(graphCandidates)
	}
	merged := make(map[string]Candidate)
	for i := range graphCandidates {
		candidate := graphCandidates[i]
		normalized, ok := normalizeCandidateForBoundary(candidate, boundary)
		if ok {
			addCandidate(merged, normalized)
		}
	}
	result := make([]Candidate, 0, len(merged))
	for key := range merged {
		candidate := merged[key]
		if !validTerm(candidate.Term) {
			continue
		}
		if candidate.Frequency <= 0 {
			candidate.Frequency = len(candidate.Evidence)
		}
		result = append(result, candidate)
	}
	sort.Slice(result, compareCandidates(result))
	return result, nil
}

func sortedValidCandidates(merged map[string]Candidate, limit int) []Candidate {
	result := make([]Candidate, 0, len(merged))
	for key := range merged {
		candidate := merged[key]
		if !validTerm(candidate.Term) {
			continue
		}
		if candidate.Frequency <= 0 {
			candidate.Frequency = len(candidate.Evidence)
		}
		result = append(result, candidate)
	}
	sort.Slice(result, compareCandidates(result))
	if limit > 0 && len(result) > limit {
		result = result[:limit]
	}
	return result
}

func topologyCandidates(topology ProjectTopology) []Candidate {
	candidates := make([]Candidate, 0, len(topology.Packages)+len(topology.Edges))
	for _, pkg := range topology.Packages {
		scopeRef := normalizeScopeRef(pkg.ScopeRef)
		if scopeRef == "" || scopeRef == "project" {
			continue
		}
		term := "包拓扑 " + scopeRef
		nodeID := pkg.NodeID
		if nodeID == "" {
			nodeID = "package:" + scopeRef
		}
		candidates = append(candidates, Candidate{
			Term:       term,
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			Kind:       "project_topology_package",
			DomainHint: "architecture",
			Frequency:  max(1, pkg.NodeCount+pkg.SymbolCount),
			Usage:      fmt.Sprintf("包 %s 包含 %d 个图谱节点、%d 个文件、%d 个符号。", scopeRef, pkg.NodeCount, pkg.FileCount, pkg.SymbolCount),
			Evidence: []Evidence{{
				Source: "graph_topology",
				NodeID: nodeID,
				File:   scopeRef,
				Anchor: scopeRef,
			}},
		})
	}
	for _, edge := range topology.Edges {
		from := normalizeScopeRef(edge.From)
		to := normalizeScopeRef(edge.To)
		if from == "" || to == "" || from == to {
			continue
		}
		kind := strings.TrimSpace(edge.Kind)
		if kind == "" {
			kind = "dependency"
		}
		term := fmt.Sprintf("包间%s %s -> %s", kind, from, to)
		candidates = append(candidates, Candidate{
			Term:       term,
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			Kind:       "project_topology_edge",
			DomainHint: "architecture",
			Frequency:  max(1, edge.Count),
			Usage:      fmt.Sprintf("图谱显示 %s 到 %s 存在 %d 条%s关系。", from, to, edge.Count, kind),
			Evidence: []Evidence{{
				Source: "graph_topology",
				NodeID: "edge:" + from + "->" + to + ":" + kind,
				File:   from,
				Anchor: from + " -> " + to,
			}},
		})
	}
	return candidates
}

func moduleConceptCandidates(terms []NormalizedTerm) []Candidate {
	candidates := make([]Candidate, 0, len(terms))
	for i := range terms {
		term := terms[i]
		if term.Scope != models.LexiconScopeModule || term.ScopeRef == "" || term.ScopeRef == "project" {
			continue
		}
		scopeRef := normalizeScopeRef(term.ScopeRef)
		candidates = append(candidates, Candidate{
			Term:       term.Term,
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			Kind:       "module_concept",
			DomainHint: term.Domain,
			Frequency:  max(1, term.CandidateCount),
			Category:   term.Category,
			Definition: term.Definition,
			Usage:      fmt.Sprintf("模块 %s 已蒸馏概念：%s", scopeRef, term.Usage),
			Evidence: []Evidence{{
				Source: "module_concept",
				File:   scopeRef,
				Anchor: term.Term,
			}},
		})
	}
	return candidates
}

func compareCandidates(candidates []Candidate) func(i, j int) bool {
	return func(i, j int) bool {
		if candidates[i].Scope != candidates[j].Scope {
			return candidates[i].Scope < candidates[j].Scope
		}
		if candidates[i].ScopeRef != candidates[j].ScopeRef {
			return candidates[i].ScopeRef < candidates[j].ScopeRef
		}
		if candidates[i].Frequency != candidates[j].Frequency {
			return candidates[i].Frequency > candidates[j].Frequency
		}
		return strings.ToLower(candidates[i].Term) < strings.ToLower(candidates[j].Term)
	}
}

func (e *Extractor) extractSourceReadmeTerms(ctx context.Context, projectID uuid.UUID, limit int) ([]Candidate, error) {
	files, _, _, err := e.sourceFiles.ListProjectFiles(ctx, projectID.String())
	if err != nil {
		return nil, err
	}

	selected := selectSourceReadmeFiles(files)
	docs := make([]readmeDoc, 0, len(selected))
	for _, file := range selected {
		content, err := e.sourceFiles.GetContentByProjectID(ctx, projectID.String(), file.Path)
		if err != nil {
			return nil, err
		}
		docs = append(docs, readmeDoc{
			Path:    file.Path,
			Content: truncateStringBytes(content, sourceReadmeMaxBytes),
			Source:  "source_readme",
		})
	}
	return extractReadmeCandidatesFromDocs(docs, limit)
}

func selectSourceReadmeFiles(files []SourceFileEntry) []SourceFileEntry {
	var rootReadme *SourceFileEntry
	docs := make([]SourceFileEntry, 0, sourceDocsMaxFiles)
	for _, file := range files {
		if file.IsDir {
			continue
		}
		clean := normalizeProjectPath(file.Path)
		lower := strings.ToLower(clean)
		switch {
		case !strings.Contains(clean, "/") && lower == "readme.md":
			copy := file
			copy.Path = clean
			rootReadme = &copy
		case isTopLevelDocsMarkdown(lower):
			copy := file
			copy.Path = clean
			docs = append(docs, copy)
		}
	}
	sort.Slice(docs, func(i, j int) bool {
		return strings.ToLower(docs[i].Path) < strings.ToLower(docs[j].Path)
	})
	if len(docs) > sourceDocsMaxFiles {
		docs = docs[:sourceDocsMaxFiles]
	}
	selected := make([]SourceFileEntry, 0, 1+len(docs))
	if rootReadme != nil {
		selected = append(selected, *rootReadme)
	}
	selected = append(selected, docs...)
	return selected
}

func isTopLevelDocsMarkdown(lowerPath string) bool {
	if !strings.HasPrefix(lowerPath, "docs/") || !strings.HasSuffix(lowerPath, ".md") {
		return false
	}
	rest := strings.TrimPrefix(lowerPath, "docs/")
	return rest != "" && !strings.Contains(rest, "/")
}

func truncateStringBytes(content string, maxBytes int) string {
	if maxBytes <= 0 || len(content) <= maxBytes {
		return content
	}
	truncated := content[:maxBytes]
	for !utf8.ValidString(truncated) && len(truncated) > 0 {
		truncated = truncated[:len(truncated)-1]
	}
	return truncated
}

type readmeDoc struct {
	Path    string
	Content string
	Source  string
}

func (e *Extractor) extractSpaceDocTerms(ctx context.Context, projectID uuid.UUID, limit int) ([]Candidate, error) {
	type row struct {
		Path        string
		ContentText string
	}
	var rows []row
	err := e.db.WithContext(ctx).Raw(`
		SELECT i.path AS path, r.content_text AS content_text
		FROM project_space_items i
		JOIN project_space_revisions r ON r.id = i.current_revision_id
		WHERE i.project_id = ?
		  AND i.deleted_at IS NULL
		  AND r.deleted_at IS NULL
		  AND lower(i.path) NOT LIKE 'artifacts/%'
		  AND lower(i.path) NOT LIKE '/artifacts/%'
		  AND COALESCE(i.source_kind, '') NOT IN ('generated', 'system')
		  AND COALESCE(i.profile_role, '') = ''
		  AND (lower(i.path) LIKE '%readme%' OR lower(i.name) LIKE '%readme%')
		ORDER BY i.path
		LIMIT ?
	`, projectID, spaceDocMaxFiles).Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	docs := make([]readmeDoc, 0, len(rows))
	for _, row := range rows {
		docs = append(docs, readmeDoc{
			Path:    row.Path,
			Content: row.ContentText,
			Source:  "space_doc",
		})
	}
	return extractReadmeCandidatesFromDocs(docs, limit)
}

func extractReadmeCandidatesFromDocs(docs []readmeDoc, limit int) ([]Candidate, error) {
	frequencies := make(map[string]int)
	evidence := make(map[string][]Evidence)
	for _, doc := range docs {
		for _, token := range tokenPattern.FindAllString(doc.Content, -1) {
			term := normalizeTerm(token)
			if !validTerm(term) || !looksLikeProperNoun(term) {
				continue
			}
			frequencies[term]++
			if len(evidence[term]) < 5 {
				evidence[term] = append(evidence[term], Evidence{
					Source: doc.Source,
					File:   normalizeProjectPath(doc.Path),
					Anchor: term,
				})
			}
		}
	}

	terms := make([]string, 0, len(frequencies))
	for term := range frequencies {
		terms = append(terms, term)
	}
	sort.Slice(terms, func(i, j int) bool {
		if frequencies[terms[i]] != frequencies[terms[j]] {
			return frequencies[terms[i]] > frequencies[terms[j]]
		}
		return strings.ToLower(terms[i]) < strings.ToLower(terms[j])
	})
	if len(terms) > limit/4 {
		terms = terms[:limit/4]
	}

	candidates := make([]Candidate, 0, len(terms))
	for _, term := range terms {
		candidates = append(candidates, Candidate{
			Term:       term,
			Scope:      models.LexiconScopeProject,
			ScopeRef:   "project",
			Kind:       "readme_term",
			DomainHint: "project",
			Frequency:  frequencies[term],
			Evidence:   evidence[term],
		})
	}
	return candidates, nil
}

func addCandidate(candidates map[string]Candidate, candidate Candidate) {
	candidate.Term = normalizeTerm(candidate.Term)
	if candidate.Scope == "" {
		candidate.Scope = models.LexiconScopeProject
	}
	if candidate.ScopeRef == "" {
		candidate.ScopeRef = "project"
	}
	key := strings.ToLower(candidate.Scope + "\x00" + candidate.ScopeRef + "\x00" + candidate.Term)
	existing, ok := candidates[key]
	if !ok {
		if candidate.Frequency <= 0 {
			candidate.Frequency = 1
		}
		candidates[key] = candidate
		return
	}
	existing.Frequency += max(1, candidate.Frequency)
	existing.Evidence = appendBoundedEvidence(existing.Evidence, candidate.Evidence, 8)
	if existing.DomainHint == "" {
		existing.DomainHint = candidate.DomainHint
	}
	candidates[key] = existing
}

func appendBoundedEvidence(dst, src []Evidence, limit int) []Evidence {
	seen := make(map[string]bool, len(dst)+len(src))
	out := make([]Evidence, 0, min(limit, len(dst)+len(src)))
	for _, ev := range append(dst, src...) {
		key := ev.Source + "\x00" + ev.NodeID + "\x00" + ev.File + "\x00" + ev.Anchor
		if seen[key] {
			continue
		}
		seen[key] = true
		out = append(out, ev)
		if len(out) >= limit {
			break
		}
	}
	return out
}

func normalizeTerm(term string) string {
	return strings.Trim(strings.TrimSpace(term), "`'\".,;:()[]{}<>")
}

func validTerm(term string) bool {
	term = normalizeTerm(term)
	if len(term) < 3 || len(term) > 80 {
		return false
	}
	if stopTerms[strings.ToLower(term)] {
		return false
	}
	hasLetter := false
	for _, r := range term {
		if unicode.IsLetter(r) {
			hasLetter = true
			continue
		}
		if unicode.IsDigit(r) || unicode.IsSpace(r) || r == '_' || r == '-' || r == '.' || r == '/' || r == ':' {
			continue
		}
		return false
	}
	return hasLetter
}

func looksLikeProperNoun(term string) bool {
	if strings.ContainsAny(term, "_/.:") {
		return true
	}
	for _, r := range term {
		return unicode.IsUpper(r)
	}
	return false
}
