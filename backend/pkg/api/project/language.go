package project

import (
	"sort"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer"
)

var sourceLanguagePriority = []string{
	analyzer.LanguageGo,
	analyzer.LanguageTypescript,
	analyzer.LanguagePython,
	analyzer.LanguageJava,
	analyzer.LanguageRust,
	analyzer.LanguageCpp,
	analyzer.LanguageC,
}

var sourceLanguageSet = func() map[string]struct{} {
	out := make(map[string]struct{}, len(sourceLanguagePriority))
	for _, lang := range sourceLanguagePriority {
		out[lang] = struct{}{}
	}
	return out
}()

func canonicalProjectLanguage(raw string) string {
	lang := strings.ToLower(strings.TrimSpace(raw))
	if _, ok := sourceLanguageSet[lang]; ok {
		return lang
	}
	return ""
}

func projectResponseLanguage(stored string, languages map[string]int) string {
	if lang := canonicalProjectLanguage(stored); lang != "" {
		return lang
	}
	return dominantProjectLanguage(languages)
}

func dominantProjectLanguage(languages map[string]int) string {
	best := ""
	bestCount := 0
	for _, lang := range sourceLanguagePriority {
		count := languages[lang]
		if count > bestCount {
			best = lang
			bestCount = count
		}
	}
	if best != "" {
		return best
	}

	var candidates []string
	for raw, count := range languages {
		if count <= 0 {
			continue
		}
		if lang := canonicalProjectLanguage(raw); lang != "" {
			candidates = append(candidates, lang)
		}
	}
	sort.Strings(candidates)
	if len(candidates) == 0 {
		return ""
	}
	return candidates[0]
}
