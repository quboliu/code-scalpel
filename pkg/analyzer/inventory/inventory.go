// Package inventory scans a source tree and reports language distribution.
package inventory

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

const (
	fileSignalWeight    int64 = 10
	shebangSignalWeight int64 = 12
	headerProbeBytes    int64 = 64 * 1024
)

// Result is the language inventory for a repository tree.
type Result struct {
	Root            string
	PrimaryLanguage string
	Languages       map[string]*LanguageStats
}

// LanguageStats summarizes files and signals for one language.
type LanguageStats struct {
	Language        string
	Files           int64
	LOC             int64
	Bytes           int64
	Extensions      map[string]int64
	Roots           []string
	ManifestSignals []ManifestSignal
	Score           int64

	rootSet map[string]struct{}
}

// ManifestSignal records manifest files that contributed language evidence.
type ManifestSignal struct {
	Path   string
	Name   string
	Weight int64
}

type manifestRule struct {
	name     string
	suffix   string
	language string
	signal   string
	weight   int64
}

var skippedDirectories = map[string]struct{}{
	".git":         {},
	".hg":          {},
	".svn":         {},
	"node_modules": {},
	"vendor":       {},
	"__pycache__":  {},
	"target":       {},
	"build":        {},
	"dist":         {},
	".next":        {},
	".cache":       {},
	"coverage":     {},
}

var extensionLanguages = map[string]string{
	".go":    "go",
	".java":  "java",
	".py":    "python",
	".pyw":   "python",
	".c":     "c",
	".cc":    "cpp",
	".cpp":   "cpp",
	".cxx":   "cpp",
	".c++":   "cpp",
	".hh":    "cpp",
	".hpp":   "cpp",
	".hxx":   "cpp",
	".h++":   "cpp",
	".rs":    "rust",
	".ts":    "typescript",
	".tsx":   "typescript",
	".mts":   "typescript",
	".cts":   "typescript",
	".js":    "javascript",
	".jsx":   "javascript",
	".mjs":   "javascript",
	".cjs":   "javascript",
	".rb":    "ruby",
	".php":   "php",
	".phtml": "php",
	".json":  "json",
	".html":  "html",
	".htm":   "html",
	".sql":   "sql",
	".sh":    "shell",
	".bash":  "shell",
	".zsh":   "shell",
	".fish":  "shell",
	".ksh":   "shell",
	".erl":   "erlang",
	".hrl":   "erlang",
	".ex":    "elixir",
	".exs":   "elixir",
}

var cppHeaderIncludes = []string{
	"#include <algorithm>",
	"#include <array>",
	"#include <condition_variable>",
	"#include <deque>",
	"#include <exception>",
	"#include <functional>",
	"#include <future>",
	"#include <iostream>",
	"#include <memory>",
	"#include <mutex>",
	"#include <optional>",
	"#include <queue>",
	"#include <stdexcept>",
	"#include <string>",
	"#include <thread>",
	"#include <type_traits>",
	"#include <unordered_map>",
	"#include <vector>",
}

var cppHeaderTokens = []string{
	"class",
	"constexpr",
	"namespace",
	"noexcept",
	"template",
	"typename",
}

var manifestRules = []manifestRule{
	{name: "go.mod", language: "go", signal: "go.mod", weight: 60},
	{name: "go.work", language: "go", signal: "go.work", weight: 45},
	{name: "pom.xml", language: "java", signal: "maven", weight: 55},
	{name: "build.gradle", language: "java", signal: "gradle", weight: 45},
	{name: "build.gradle.kts", language: "java", signal: "gradle", weight: 45},
	{name: "settings.gradle", language: "java", signal: "gradle", weight: 25},
	{name: "settings.gradle.kts", language: "java", signal: "gradle", weight: 25},
	{name: "Cargo.toml", language: "rust", signal: "cargo", weight: 60},
	{name: "pyproject.toml", language: "python", signal: "pyproject", weight: 55},
	{name: "requirements.txt", language: "python", signal: "requirements", weight: 40},
	{name: "setup.py", language: "python", signal: "setup.py", weight: 45},
	{name: "setup.cfg", language: "python", signal: "setup.cfg", weight: 30},
	{name: "tox.ini", language: "python", signal: "tox", weight: 25},
	{name: "Pipfile", language: "python", signal: "pipfile", weight: 35},
	{name: "poetry.lock", language: "python", signal: "poetry", weight: 25},
	{name: "tsconfig.json", language: "typescript", signal: "tsconfig", weight: 65},
	{name: "package.json", language: "javascript", signal: "package.json", weight: 35},
	{name: "composer.json", language: "php", signal: "composer", weight: 50},
	{name: "Gemfile", language: "ruby", signal: "gemfile", weight: 50},
	{name: "Rakefile", language: "ruby", signal: "rakefile", weight: 25},
	{suffix: ".gemspec", language: "ruby", signal: "gemspec", weight: 40},
	{name: "mix.exs", language: "elixir", signal: "mix", weight: 60},
	{name: "mix.lock", language: "elixir", signal: "mix.lock", weight: 20},
	{name: "rebar.config", language: "erlang", signal: "rebar", weight: 45},
	{name: "erlang.mk", language: "erlang", signal: "erlang.mk", weight: 35},
}

var primaryOrder = map[string]int{
	"go":         0,
	"typescript": 1,
	"javascript": 2,
	"python":     3,
	"java":       4,
	"rust":       5,
	"cpp":        6,
	"c":          7,
	"ruby":       8,
	"php":        9,
	"elixir":     10,
	"erlang":     11,
	"shell":      12,
	"html":       13,
	"sql":        14,
	"json":       15,
}

// Scan walks root and builds a language inventory.
func Scan(root string) (*Result, error) {
	root = strings.TrimSpace(root)
	if root == "" {
		return nil, errors.New("inventory root is empty")
	}
	root = filepath.Clean(root)
	info, err := os.Stat(root)
	if err != nil {
		return nil, err
	}
	if !info.IsDir() {
		return nil, fmt.Errorf("inventory root is not a directory: %s", root)
	}

	result := &Result{
		Root:      root,
		Languages: make(map[string]*LanguageStats),
	}
	err = filepath.WalkDir(root, func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if path == root {
			return nil
		}
		name := entry.Name()
		if entry.IsDir() {
			if ShouldSkipDir(name) {
				return filepath.SkipDir
			}
			return nil
		}
		if entry.Type()&os.ModeSymlink != 0 {
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if !info.Mode().IsRegular() {
			return nil
		}

		rel, err := filepath.Rel(root, path)
		if err != nil {
			return err
		}
		rel = filepath.ToSlash(rel)
		for _, rule := range matchingManifestRules(name) {
			stats := result.statsFor(rule.language)
			stats.Score += rule.weight
			stats.ManifestSignals = append(stats.ManifestSignals, ManifestSignal{
				Path:   rel,
				Name:   rule.signal,
				Weight: rule.weight,
			})
			stats.addRoot(rootOf(rel))
		}

		ext := strings.ToLower(filepath.Ext(name))
		language, err := languageForFile(path, ext)
		if err != nil {
			return err
		}
		score := fileSignalWeight
		if language == "" {
			if shebang, err := detectShebangLanguage(path); err != nil {
				return err
			} else if shebang != "" {
				language = shebang
				score = shebangSignalWeight
			}
		}
		if language == "" {
			return nil
		}

		loc, err := countLines(path)
		if err != nil {
			return err
		}
		stats := result.statsFor(language)
		stats.Files++
		stats.LOC += loc
		stats.Bytes += info.Size()
		stats.Score += score
		if stats.Extensions == nil {
			stats.Extensions = make(map[string]int64)
		}
		if ext == "" {
			ext = "<none>"
		}
		stats.Extensions[ext]++
		stats.addRoot(rootOf(rel))
		return nil
	})
	if err != nil {
		return nil, err
	}
	result.finalize()
	return result, nil
}

// ShouldSkipDir reports whether a directory should be ignored during source inventory.
func ShouldSkipDir(name string) bool {
	_, ok := skippedDirectories[name]
	return ok
}

func (r *Result) statsFor(language string) *LanguageStats {
	stats := r.Languages[language]
	if stats != nil {
		return stats
	}
	stats = &LanguageStats{
		Language:   language,
		Extensions: make(map[string]int64),
		rootSet:    make(map[string]struct{}),
	}
	r.Languages[language] = stats
	return stats
}

func (s *LanguageStats) addRoot(root string) {
	if s.rootSet == nil {
		s.rootSet = make(map[string]struct{})
	}
	s.rootSet[root] = struct{}{}
}

func (r *Result) finalize() {
	for _, stats := range r.Languages {
		stats.Roots = make([]string, 0, len(stats.rootSet))
		for root := range stats.rootSet {
			stats.Roots = append(stats.Roots, root)
		}
		sort.Strings(stats.Roots)
		stats.rootSet = nil
		sort.Slice(stats.ManifestSignals, func(i, j int) bool {
			if stats.ManifestSignals[i].Path != stats.ManifestSignals[j].Path {
				return stats.ManifestSignals[i].Path < stats.ManifestSignals[j].Path
			}
			return stats.ManifestSignals[i].Name < stats.ManifestSignals[j].Name
		})
	}

	languages := make([]*LanguageStats, 0, len(r.Languages))
	for _, stats := range r.Languages {
		languages = append(languages, stats)
	}
	sort.Slice(languages, func(i, j int) bool {
		a, b := languages[i], languages[j]
		if a.Score != b.Score {
			return a.Score > b.Score
		}
		if a.Files != b.Files {
			return a.Files > b.Files
		}
		if a.LOC != b.LOC {
			return a.LOC > b.LOC
		}
		return languagePriority(a.Language) < languagePriority(b.Language)
	})
	if len(languages) > 0 {
		r.PrimaryLanguage = languages[0].Language
	}
}

func languagePriority(language string) int {
	if priority, ok := primaryOrder[language]; ok {
		return priority
	}
	return 1000
}

func languageForFile(path, ext string) (string, error) {
	if ext == ".h" {
		return detectCHeaderLanguage(path)
	}
	return extensionLanguages[ext], nil
}

func detectCHeaderLanguage(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()

	buf := make([]byte, headerProbeBytes)
	n, err := file.Read(buf)
	if err != nil && err != io.EOF {
		return "", err
	}
	text := strings.ToLower(string(buf[:n]))
	score := 0
	for _, include := range cppHeaderIncludes {
		if strings.Contains(text, include) {
			score += 2
		}
	}
	for _, token := range cppHeaderTokens {
		if containsWord(text, token) {
			score += 3
		}
	}
	for _, token := range []string{"std::", "public:", "private:", "protected:", "operator()", "operator=", "&&"} {
		if strings.Contains(text, token) {
			score += 3
		}
	}
	if score >= 3 {
		return "cpp", nil
	}
	return "c", nil
}

func containsWord(text, word string) bool {
	start := 0
	for {
		idx := strings.Index(text[start:], word)
		if idx < 0 {
			return false
		}
		pos := start + idx
		beforeOK := pos == 0 || !isIdentifierChar(text[pos-1])
		after := pos + len(word)
		afterOK := after >= len(text) || !isIdentifierChar(text[after])
		if beforeOK && afterOK {
			return true
		}
		start = after
	}
}

func isIdentifierChar(ch byte) bool {
	return ch == '_' || ch >= '0' && ch <= '9' || ch >= 'a' && ch <= 'z' || ch >= 'A' && ch <= 'Z'
}

func matchingManifestRules(name string) []manifestRule {
	base := strings.ToLower(name)
	var out []manifestRule
	for _, rule := range manifestRules {
		if rule.name != "" && strings.EqualFold(name, rule.name) {
			out = append(out, rule)
			continue
		}
		if rule.suffix != "" && strings.HasSuffix(base, strings.ToLower(rule.suffix)) {
			out = append(out, rule)
		}
	}
	return out
}

func detectShebangLanguage(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()

	buf := make([]byte, 256)
	n, err := file.Read(buf)
	if err != nil && err != io.EOF {
		return "", err
	}
	line := string(buf[:n])
	if idx := strings.IndexByte(line, '\n'); idx >= 0 {
		line = line[:idx]
	}
	line = strings.ToLower(strings.TrimSpace(line))
	if !strings.HasPrefix(line, "#!") {
		return "", nil
	}
	switch {
	case strings.Contains(line, "ts-node"), strings.Contains(line, "deno"):
		return "typescript", nil
	case strings.Contains(line, "python"):
		return "python", nil
	case strings.Contains(line, "ruby"):
		return "ruby", nil
	case strings.Contains(line, "php"):
		return "php", nil
	case strings.Contains(line, "node"):
		return "javascript", nil
	case strings.Contains(line, "elixir"):
		return "elixir", nil
	case strings.Contains(line, "escript"), strings.Contains(line, "erl"):
		return "erlang", nil
	case strings.Contains(line, "bash"), strings.Contains(line, "/sh"), strings.Contains(line, " sh"), strings.Contains(line, " zsh"),
		strings.Contains(line, " fish"), strings.Contains(line, " ksh"):
		return "shell", nil
	default:
		return "", nil
	}
}

func countLines(path string) (int64, error) {
	file, err := os.Open(path)
	if err != nil {
		return 0, err
	}
	defer file.Close()

	var lines int64
	var sawByte bool
	var last byte
	buf := make([]byte, 32*1024)
	for {
		n, readErr := file.Read(buf)
		if n > 0 {
			sawByte = true
			last = buf[n-1]
			for _, b := range buf[:n] {
				if b == '\n' {
					lines++
				}
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return 0, readErr
		}
	}
	if sawByte && last != '\n' {
		lines++
	}
	return lines, nil
}

func rootOf(rel string) string {
	rel = filepath.ToSlash(filepath.Clean(rel))
	dir := filepath.ToSlash(filepath.Dir(rel))
	if dir == "." || dir == "" {
		return "."
	}
	if idx := strings.IndexByte(dir, '/'); idx >= 0 {
		return dir[:idx]
	}
	return dir
}
