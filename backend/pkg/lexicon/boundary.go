package lexicon

import (
	"bufio"
	"context"
	"path"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var filePositionSuffixPattern = regexp.MustCompile(`:\d+(?::\d+)?$`)

type projectBoundary struct {
	RootModule string
}

func loadProjectBoundary(ctx context.Context, db *gorm.DB, projectID uuid.UUID) projectBoundary {
	if db == nil {
		return projectBoundary{}
	}
	type row struct {
		ContentText string
	}
	var result row
	err := db.WithContext(ctx).Raw(`
		SELECT r.content_text AS content_text
		FROM project_space_items i
		JOIN project_space_revisions r ON r.id = i.current_revision_id
		WHERE i.project_id = ?
		  AND i.deleted_at IS NULL
		  AND r.deleted_at IS NULL
		  AND lower(i.name) = 'go.mod'
		ORDER BY i.path
		LIMIT 1
	`, projectID).Scan(&result).Error
	if err != nil {
		return projectBoundary{}
	}
	return projectBoundary{RootModule: parseGoModulePath(result.ContentText)}
}

func parseGoModulePath(content string) string {
	scanner := bufio.NewScanner(strings.NewReader(content))
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "//") {
			continue
		}
		if !strings.HasPrefix(line, "module ") && line != "module" {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) >= 2 && fields[0] == "module" {
			return strings.Trim(fields[1], "`\"")
		}
	}
	return ""
}

func normalizeCandidateForBoundary(candidate Candidate, boundary projectBoundary) (Candidate, bool) {
	candidate.Term = normalizeTerm(candidate.Term)
	if candidate.Scope == "" {
		candidate.Scope = models.LexiconScopeProject
	}
	if candidate.ScopeRef == "" {
		candidate.ScopeRef = "project"
	}
	candidate.ScopeRef = normalizeScopeRef(candidate.ScopeRef)
	for i := range candidate.Evidence {
		candidate.Evidence[i].File = normalizeProjectPath(candidate.Evidence[i].File)
		candidate.Evidence[i].Anchor = normalizeTerm(candidate.Evidence[i].Anchor)
	}
	if candidate.Scope == models.LexiconScopeModule {
		if file := firstProjectEvidenceFile(candidate.Evidence); file != "" {
			dir := path.Dir(file)
			if dir == "." || dir == "/" {
				dir = "project"
			}
			candidate.ScopeRef = dir
		}
	}
	if candidate.ScopeRef == "." || candidate.ScopeRef == "/" || candidate.ScopeRef == "" {
		candidate.ScopeRef = "project"
	}
	if !candidateAllowedByBoundary(candidate, boundary) {
		return Candidate{}, false
	}
	return candidate, true
}

func inferBoundaryFromCandidates(candidates []Candidate) projectBoundary {
	candidatesByRoot := map[string]int{}
	for i := range candidates {
		candidate := candidates[i]
		dir := ""
		for _, ev := range candidate.Evidence {
			file := normalizeProjectPath(ev.File)
			if !isProjectRelativeFile(file) {
				continue
			}
			dir = path.Dir(file)
			if dir == "." || dir == "/" || dir == "project" {
				dir = ""
			}
			break
		}
		if dir == "" {
			continue
		}
		for _, ref := range candidateQualifiedRefs(candidate) {
			if root := inferRootModuleFromRef(ref, dir); root != "" {
				candidatesByRoot[root]++
			}
		}
	}
	bestRoot := ""
	bestCount := 0
	for root, count := range candidatesByRoot {
		if count > bestCount || (count == bestCount && len(root) > len(bestRoot)) {
			bestRoot = root
			bestCount = count
		}
	}
	return projectBoundary{RootModule: bestRoot}
}

func inferRootModuleFromRef(ref string, relDir string) string {
	ref = strings.TrimSpace(strings.TrimPrefix(ref, "pkg:"))
	ref = strings.TrimPrefix(ref, "func:")
	ref = strings.TrimPrefix(ref, "method:")
	ref = strings.TrimPrefix(ref, "struct:")
	ref = strings.TrimPrefix(ref, "interface:")
	ref = strings.TrimPrefix(ref, "type:")
	ref = strings.TrimPrefix(ref, "alias:")
	relDir = strings.Trim(strings.TrimSpace(relDir), "/")
	if ref == "" || relDir == "" {
		return ""
	}
	marker := "/" + relDir
	idx := strings.Index(ref, marker)
	if idx <= 0 {
		return ""
	}
	root := ref[:idx]
	if !strings.Contains(root, ".") || strings.ContainsAny(root, " \t\n") {
		return ""
	}
	return root
}

func normalizeScopeRef(scopeRef string) string {
	scopeRef = strings.TrimSpace(scopeRef)
	if scopeRef == "" || scopeRef == "project" {
		return scopeRef
	}
	if strings.Contains(scopeRef, "/") || strings.Contains(scopeRef, `\`) {
		return normalizeProjectPath(scopeRef)
	}
	return scopeRef
}

func normalizeProjectPath(raw string) string {
	value := strings.TrimSpace(raw)
	if value == "" {
		return ""
	}
	value = strings.Trim(value, "`\"'")
	value = strings.ReplaceAll(value, `\`, "/")
	value = filePositionSuffixPattern.ReplaceAllString(value, "")
	if idx := strings.Index(value, "/source/"); idx >= 0 {
		value = value[idx+len("/source/"):]
	} else {
		value = strings.TrimPrefix(value, "source/")
	}
	value = path.Clean(value)
	value = strings.TrimPrefix(value, "./")
	if value == "." || value == "/" {
		return ""
	}
	return value
}

func candidateAllowedByBoundary(candidate Candidate, boundary projectBoundary) bool {
	if strings.EqualFold(candidate.Kind, "readme_term") {
		return true
	}
	if firstProjectEvidenceFile(candidate.Evidence) != "" {
		return true
	}
	if boundary.RootModule == "" {
		return true
	}
	for _, ref := range candidateQualifiedRefs(candidate) {
		if belongsToRootModule(ref, boundary.RootModule) {
			return true
		}
	}
	return false
}

func firstProjectEvidenceFile(evidence []Evidence) string {
	for _, ev := range evidence {
		file := normalizeProjectPath(ev.File)
		if isProjectRelativeFile(file) {
			return file
		}
	}
	return ""
}

func isProjectRelativeFile(file string) bool {
	if file == "" || strings.HasPrefix(file, "/") {
		return false
	}
	lower := strings.ToLower(file)
	if strings.HasPrefix(lower, "usr/local/go/") ||
		strings.HasPrefix(lower, "usr/lib/go/") ||
		strings.HasPrefix(lower, "goroot/") ||
		strings.Contains(lower, "/pkg/mod/") ||
		strings.HasPrefix(lower, "go/pkg/mod/") ||
		strings.HasPrefix(lower, "tmp/") ||
		strings.HasPrefix(lower, "var/tmp/") ||
		strings.HasPrefix(lower, "home/") {
		return false
	}
	return true
}

func candidateQualifiedRefs(candidate Candidate) []string {
	refs := []string{candidate.ScopeRef, candidate.Term}
	for _, ev := range candidate.Evidence {
		refs = append(refs, ev.Anchor, ev.NodeID)
	}
	out := make([]string, 0, len(refs))
	for _, ref := range refs {
		ref = strings.TrimSpace(strings.TrimPrefix(ref, "pkg:"))
		if ref != "" {
			out = append(out, ref)
		}
	}
	return out
}

func belongsToRootModule(value string, rootModule string) bool {
	value = strings.TrimSpace(strings.TrimPrefix(value, "pkg:"))
	rootModule = strings.TrimSpace(rootModule)
	if value == "" || rootModule == "" {
		return false
	}
	return value == rootModule ||
		strings.HasPrefix(value, rootModule+"/") ||
		strings.HasPrefix(value, rootModule+".")
}
