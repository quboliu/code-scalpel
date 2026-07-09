package lexicon

import (
	"fmt"
	"path"
	"sort"
	"strings"
	"unicode"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type SymbolGlossaryOptions struct {
	FileLimit int
	TermLimit int
}

type SymbolGlossaryStats struct {
	CandidateCount int
	ModuleCount    int
	FileCount      int
	TermCount      int
	TruncatedCount int
}

type SymbolAnnotator struct {
	options SymbolGlossaryOptions
}

func NewSymbolAnnotator(options SymbolGlossaryOptions) *SymbolAnnotator {
	if options.FileLimit <= 0 {
		options.FileLimit = DefaultSymbolFileLimit
	}
	if options.TermLimit <= 0 {
		options.TermLimit = DefaultSymbolTermLimit
	}
	return &SymbolAnnotator{options: options}
}

func (a *SymbolAnnotator) Annotate(candidates []Candidate) ([]NormalizedTerm, SymbolGlossaryStats) {
	if a == nil {
		a = NewSymbolAnnotator(SymbolGlossaryOptions{})
	}
	candidates = normalizeSymbolCandidates(candidates)
	stats := SymbolGlossaryStats{CandidateCount: len(candidates)}
	if len(candidates) == 0 {
		return nil, stats
	}

	terms := []NormalizedTerm{}
	moduleTerms := a.moduleAnnotations(candidates)
	stats.ModuleCount = len(moduleTerms)
	terms = append(terms, moduleTerms...)

	fileTerms, fileDropped := a.fileAnnotations(candidates)
	stats.FileCount = len(fileTerms)
	stats.TruncatedCount += fileDropped
	terms = append(terms, fileTerms...)

	symbolTerms, symbolDropped := a.symbolAnnotations(candidates)
	stats.TermCount = len(symbolTerms)
	stats.TruncatedCount += symbolDropped
	terms = append(terms, symbolTerms...)

	sort.Slice(terms, func(i, j int) bool {
		if terms[i].Scope != terms[j].Scope {
			return terms[i].Scope < terms[j].Scope
		}
		if terms[i].ScopeRef != terms[j].ScopeRef {
			return terms[i].ScopeRef < terms[j].ScopeRef
		}
		return strings.ToLower(terms[i].Term) < strings.ToLower(terms[j].Term)
	})
	return terms, stats
}

func normalizeSymbolCandidates(candidates []Candidate) []Candidate {
	out := make([]Candidate, 0, len(candidates))
	for i := range candidates {
		candidate := candidates[i]
		candidate.Term = normalizeTerm(candidate.Term)
		candidate.ScopeRef = normalizeScopeRef(candidate.ScopeRef)
		candidate.Evidence = normalizeTermEvidence(candidate.Evidence)
		if candidate.Term == "" || len(candidate.Evidence) == 0 {
			continue
		}
		if candidate.Scope == "" {
			candidate.Scope = models.LexiconScopeModule
		}
		if candidate.ScopeRef == "" {
			if file := firstProjectEvidenceFile(candidate.Evidence); file != "" {
				candidate.ScopeRef = path.Dir(file)
			}
			if candidate.ScopeRef == "" || candidate.ScopeRef == "." || candidate.ScopeRef == "/" {
				candidate.ScopeRef = "project"
			}
		}
		if candidate.Frequency <= 0 {
			candidate.Frequency = len(candidate.Evidence)
		}
		out = append(out, candidate)
	}
	return out
}

func (a *SymbolAnnotator) moduleAnnotations(candidates []Candidate) []NormalizedTerm {
	grouped := map[string][]Candidate{}
	for i := range candidates {
		candidate := candidates[i]
		module := candidate.ScopeRef
		if file := firstProjectEvidenceFile(candidate.Evidence); file != "" {
			module = path.Dir(file)
			if module == "." || module == "/" {
				module = "project"
			}
		}
		if module == "" {
			module = "project"
		}
		grouped[module] = append(grouped[module], candidate)
	}
	modules := make([]string, 0, len(grouped))
	for module := range grouped {
		modules = append(modules, module)
	}
	sort.Strings(modules)
	out := make([]NormalizedTerm, 0, len(modules))
	for _, module := range modules {
		group := grouped[module]
		out = append(out, NormalizedTerm{
			EntryKind:      models.LexiconEntryKindSymbol,
			Term:           module,
			Scope:          models.LexiconScopeModule,
			ScopeRef:       module,
			Definition:     fmt.Sprintf("模块 %s 汇集 %d 个实现符号，主要包含 %s。", module, len(group), summarizeKinds(group)),
			Domain:         "symbol",
			Evidence:       representativeEvidence(group),
			CandidateCount: len(group),
		})
	}
	return out
}

func (a *SymbolAnnotator) fileAnnotations(candidates []Candidate) ([]NormalizedTerm, int) {
	grouped := map[string][]Candidate{}
	for i := range candidates {
		candidate := candidates[i]
		for _, ev := range candidate.Evidence {
			file := normalizeProjectPath(ev.File)
			if file == "" {
				continue
			}
			grouped[file] = append(grouped[file], candidate)
			break
		}
	}
	files := make([]string, 0, len(grouped))
	for file := range grouped {
		files = append(files, file)
	}
	sort.Slice(files, func(i, j int) bool {
		left, right := grouped[files[i]], grouped[files[j]]
		if exportedScore(left) != exportedScore(right) {
			return exportedScore(left) > exportedScore(right)
		}
		if len(left) != len(right) {
			return len(left) > len(right)
		}
		return files[i] < files[j]
	})
	dropped := 0
	if len(files) > a.options.FileLimit {
		dropped = len(files) - a.options.FileLimit
		files = files[:a.options.FileLimit]
	}
	out := make([]NormalizedTerm, 0, len(files))
	for _, file := range files {
		group := grouped[file]
		out = append(out, NormalizedTerm{
			EntryKind:      models.LexiconEntryKindSymbol,
			Term:           file,
			Scope:          models.LexiconScopeFile,
			ScopeRef:       file,
			Definition:     fmt.Sprintf("文件 %s 定义 %d 个关键符号，主要包含 %s。", file, len(group), summarizeKinds(group)),
			Domain:         "symbol",
			Evidence:       representativeEvidence(group),
			CandidateCount: len(group),
		})
	}
	return out, dropped
}

func (a *SymbolAnnotator) symbolAnnotations(candidates []Candidate) ([]NormalizedTerm, int) {
	sort.Slice(candidates, func(i, j int) bool {
		if isExportedCandidate(candidates[i]) != isExportedCandidate(candidates[j]) {
			return isExportedCandidate(candidates[i])
		}
		if candidates[i].Frequency != candidates[j].Frequency {
			return candidates[i].Frequency > candidates[j].Frequency
		}
		if candidates[i].ScopeRef != candidates[j].ScopeRef {
			return candidates[i].ScopeRef < candidates[j].ScopeRef
		}
		return strings.ToLower(candidates[i].Term) < strings.ToLower(candidates[j].Term)
	})
	dropped := 0
	if len(candidates) > a.options.TermLimit {
		dropped = len(candidates) - a.options.TermLimit
		candidates = candidates[:a.options.TermLimit]
	}
	out := make([]NormalizedTerm, 0, len(candidates))
	for i := range candidates {
		candidate := candidates[i]
		scopeRef := candidate.ScopeRef
		if file := firstProjectEvidenceFile(candidate.Evidence); file != "" {
			scopeRef = file
		}
		out = append(out, NormalizedTerm{
			EntryKind:      models.LexiconEntryKindSymbol,
			Term:           candidate.Term,
			Scope:          models.LexiconScopeFile,
			ScopeRef:       scopeRef,
			Definition:     symbolDefinition(candidate, scopeRef),
			Domain:         "symbol",
			Evidence:       candidate.Evidence,
			CandidateCount: max(1, candidate.Frequency),
		})
	}
	return out, dropped
}

func summarizeKinds(candidates []Candidate) string {
	counts := map[string]int{}
	for i := range candidates {
		candidate := candidates[i]
		kind := strings.TrimSpace(strings.ToLower(candidate.Kind))
		if kind == "" {
			kind = "symbol"
		}
		counts[kind]++
	}
	kinds := make([]string, 0, len(counts))
	for kind := range counts {
		kinds = append(kinds, kind)
	}
	sort.Slice(kinds, func(i, j int) bool {
		if counts[kinds[i]] != counts[kinds[j]] {
			return counts[kinds[i]] > counts[kinds[j]]
		}
		return kinds[i] < kinds[j]
	})
	if len(kinds) > 3 {
		kinds = kinds[:3]
	}
	return strings.Join(kinds, "、")
}

func representativeEvidence(candidates []Candidate) []Evidence {
	out := []Evidence{}
	for i := range candidates {
		candidate := candidates[i]
		out = appendBoundedEvidence(out, candidate.Evidence, 5)
		if len(out) >= 5 {
			break
		}
	}
	return out
}

func exportedScore(candidates []Candidate) int {
	score := 0
	for i := range candidates {
		candidate := candidates[i]
		if isExportedCandidate(candidate) {
			score++
		}
	}
	return score
}

func isExportedCandidate(candidate Candidate) bool {
	if candidate.Exported {
		return true
	}
	kind := strings.ToLower(candidate.Kind)
	if strings.Contains(kind, "export") || strings.Contains(kind, "public") || strings.Contains(kind, "api") {
		return true
	}
	for _, r := range candidate.Term {
		return unicode.IsUpper(r)
	}
	return false
}

func symbolDefinition(candidate Candidate, scopeRef string) string {
	kind := strings.TrimSpace(strings.ToLower(candidate.Kind))
	if kind == "" {
		kind = "symbol"
	}
	visibility := "内部"
	if isExportedCandidate(candidate) {
		visibility = "导出"
	}
	return fmt.Sprintf("%s %s 是 %s 中的%s实现符号。", kind, candidate.Term, scopeRef, visibility)
}
