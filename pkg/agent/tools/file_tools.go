package tools

import (
	"context"
	"fmt"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// FileTreeProvider extends FileContentProvider with tree/search capabilities.
// Implemented by files.Service (pkg/api/files).
type FileTreeProvider interface {
	FileContentProvider
	// GetTreeFlat returns a flat file list for the project.
	GetTreeFlat(ctx context.Context, projectID string) ([]FileEntry, int, int, error)
}

// FileEntry describes a single file or directory.
type FileEntry struct {
	Path  string `json:"path"`
	Name  string `json:"name"`
	IsDir bool   `json:"is_dir"`
	Size  int64  `json:"size"`
}

// ============================================================
// ListFilesTool — 递归文件树浏览
// ============================================================

type ListFilesTool struct {
	Provider FileTreeProvider
}

func (t *ListFilesTool) Name() string                    { return "list_files" }
func (t *ListFilesTool) Description() string             { return "List files and directories in the project source tree. Supports directory filtering and glob patterns." }
func (t *ListFilesTool) IsReadOnly() bool                { return true }
func (t *ListFilesTool) IsConcurrencySafe() bool         { return true }
func (t *ListFilesTool) Category() agent.ToolCategory    { return agent.ToolCategoryFile }

func (t *ListFilesTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "dir", Type: "string", Required: false, Description: "Filter to files under this directory path"},
		{Name: "pattern", Type: "string", Required: false, Description: "Glob pattern filter (e.g. '*.go', '**/*_test.go')"},
		{Name: "limit", Type: "integer", Required: false, Description: "Max files to return (default 200)"},
	}
}

func (t *ListFilesTool) Validate(args map[string]any) error { return requireProjectID(args) }

func (t *ListFilesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Provider == nil {
		return nil, fmt.Errorf("file tree provider not available")
	}
	projectID := getString(args, "project_id")
	dir := getString(args, "dir")
	pattern := getString(args, "pattern")
	limit := getInt(args, "limit", 200)

	files, totalFiles, totalDirs, err := t.Provider.GetTreeFlat(ctx, projectID)
	if err != nil {
		return nil, err
	}

	var result []FileEntry
	for _, f := range files {
		if dir != "" && !strings.HasPrefix(f.Path, dir) {
			continue
		}
		if pattern != "" {
			matched, _ := filepath.Match(pattern, filepath.Base(f.Path))
			if !matched {
				continue
			}
		}
		result = append(result, f)
		if len(result) >= limit {
			break
		}
	}

	return map[string]any{
		"files":       result,
		"count":       len(result),
		"total_files": totalFiles,
		"total_dirs":  totalDirs,
		"truncated":   len(result) >= limit,
	}, nil
}

// ============================================================
// SearchInFilesTool — 文件内容正则搜索
// ============================================================

type SearchInFilesTool struct {
	Provider FileTreeProvider
}

func (t *SearchInFilesTool) Name() string                    { return "search_in_files" }
func (t *SearchInFilesTool) Description() string             { return "Search for a regex pattern across all project source files. Returns matching lines with file path and line number." }
func (t *SearchInFilesTool) IsReadOnly() bool                { return true }
func (t *SearchInFilesTool) IsConcurrencySafe() bool         { return true }
func (t *SearchInFilesTool) Category() agent.ToolCategory    { return agent.ToolCategoryFile }

func (t *SearchInFilesTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "pattern", Type: "string", Required: true, Description: "Regex pattern to search for"},
		{Name: "file_glob", Type: "string", Required: false, Description: "Only search files matching this glob (e.g. '*.go')"},
		{Name: "limit", Type: "integer", Required: false, Description: "Max results (default 50)"},
	}
}

func (t *SearchInFilesTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "pattern")
}

type searchMatch struct {
	File    string `json:"file"`
	Line    int    `json:"line"`
	Text    string `json:"text"`
	Context string `json:"context,omitempty"`
}

func (t *SearchInFilesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Provider == nil {
		return nil, fmt.Errorf("file tree provider not available")
	}
	projectID := getString(args, "project_id")
	patternStr := getString(args, "pattern")
	fileGlob := getString(args, "file_glob")
	limit := getInt(args, "limit", 50)

	re, err := regexp.Compile(patternStr)
	if err != nil {
		return nil, fmt.Errorf("invalid regex: %w", err)
	}

	files, _, _, err := t.Provider.GetTreeFlat(ctx, projectID)
	if err != nil {
		return nil, err
	}

	var matches []searchMatch
	for _, f := range files {
		if f.IsDir {
			continue
		}
		if fileGlob != "" {
			matched, _ := filepath.Match(fileGlob, filepath.Base(f.Path))
			if !matched {
				continue
			}
		}

		content, err := t.Provider.GetContentByProjectID(ctx, projectID, f.Path)
		if err != nil {
			continue // skip unreadable files
		}

		lines := strings.Split(content, "\n")
		for i, line := range lines {
			if re.MatchString(line) {
				matches = append(matches, searchMatch{
					File: f.Path,
					Line: i + 1,
					Text: truncateLine(line, 200),
				})
				if len(matches) >= limit {
					return map[string]any{
						"matches":   matches,
						"count":     len(matches),
						"truncated": true,
					}, nil
				}
			}
		}
	}

	return map[string]any{
		"matches":   matches,
		"count":     len(matches),
		"truncated": false,
	}, nil
}

// ============================================================
// DiffFilesTool — 两文件代码对比
// ============================================================

type DiffFilesTool struct {
	Provider FileContentProvider
}

func (t *DiffFilesTool) Name() string                    { return "diff_files" }
func (t *DiffFilesTool) Description() string             { return "Compare two source files and return a unified diff showing the differences." }
func (t *DiffFilesTool) IsReadOnly() bool                { return true }
func (t *DiffFilesTool) IsConcurrencySafe() bool         { return true }
func (t *DiffFilesTool) Category() agent.ToolCategory    { return agent.ToolCategoryFile }

func (t *DiffFilesTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "file_a", Type: "string", Required: true, Description: "First file path"},
		{Name: "file_b", Type: "string", Required: true, Description: "Second file path"},
	}
}

func (t *DiffFilesTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	if err := requireString(args, "file_a"); err != nil {
		return err
	}
	return requireString(args, "file_b")
}

func (t *DiffFilesTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Provider == nil {
		return nil, fmt.Errorf("file content provider not available")
	}
	projectID := getString(args, "project_id")
	fileA := getString(args, "file_a")
	fileB := getString(args, "file_b")

	contentA, err := t.Provider.GetContentByProjectID(ctx, projectID, fileA)
	if err != nil {
		return nil, fmt.Errorf("cannot read %s: %w", fileA, err)
	}
	contentB, err := t.Provider.GetContentByProjectID(ctx, projectID, fileB)
	if err != nil {
		return nil, fmt.Errorf("cannot read %s: %w", fileB, err)
	}

	linesA := strings.Split(contentA, "\n")
	linesB := strings.Split(contentB, "\n")

	diff := computeSimpleDiff(linesA, linesB, fileA, fileB)

	return map[string]any{
		"file_a":      fileA,
		"file_b":      fileB,
		"lines_a":     len(linesA),
		"lines_b":     len(linesB),
		"diff":        diff,
		"has_changes": len(diff) > 0,
	}, nil
}

// ============================================================
// GetFileMetadataTool — 文件元信息
// ============================================================

type GetFileMetadataTool struct {
	Provider FileContentProvider
}

func (t *GetFileMetadataTool) Name() string                    { return "get_file_metadata" }
func (t *GetFileMetadataTool) Description() string             { return "Get metadata for a source file including size, line count, and extension." }
func (t *GetFileMetadataTool) IsReadOnly() bool                { return true }
func (t *GetFileMetadataTool) IsConcurrencySafe() bool         { return true }
func (t *GetFileMetadataTool) Category() agent.ToolCategory    { return agent.ToolCategoryFile }

func (t *GetFileMetadataTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "project_id", Type: "string", Required: true, Description: "Project UUID"},
		{Name: "file", Type: "string", Required: true, Description: "Source file path"},
	}
}

func (t *GetFileMetadataTool) Validate(args map[string]any) error {
	if err := requireProjectID(args); err != nil {
		return err
	}
	return requireString(args, "file")
}

func (t *GetFileMetadataTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Provider == nil {
		return nil, fmt.Errorf("file provider not available")
	}
	projectID := getString(args, "project_id")
	filePath := getString(args, "file")

	content, err := t.Provider.GetContentByProjectID(ctx, projectID, filePath)
	if err != nil {
		return nil, err
	}

	lines := strings.Split(content, "\n")
	ext := filepath.Ext(filePath)

	return map[string]any{
		"path":       filePath,
		"name":       filepath.Base(filePath),
		"extension":  ext,
		"size_bytes": len(content),
		"line_count": len(lines),
		"language":   langFromExt(ext),
	}, nil
}

// ============================================================
// Helpers
// ============================================================

func truncateLine(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if len(s) > maxLen {
		return s[:maxLen] + "..."
	}
	return s
}

func langFromExt(ext string) string {
	switch strings.ToLower(ext) {
	case ".go":
		return "go"
	case ".java":
		return "java"
	case ".rs":
		return "rust"
	case ".py":
		return "python"
	case ".js":
		return "javascript"
	case ".ts", ".tsx":
		return "typescript"
	case ".c", ".h":
		return "c"
	case ".cpp", ".cc", ".cxx", ".hpp":
		return "cpp"
	case ".rb":
		return "ruby"
	case ".php":
		return "php"
	case ".sh", ".bash":
		return "shell"
	case ".sql":
		return "sql"
	case ".json":
		return "json"
	case ".yaml", ".yml":
		return "yaml"
	case ".xml":
		return "xml"
	case ".md":
		return "markdown"
	default:
		return "text"
	}
}

// computeSimpleDiff produces a basic unified diff representation.
func computeSimpleDiff(linesA, linesB []string, nameA, nameB string) string {
	// Simple line-by-line comparison (not full LCS, but sufficient for agent use)
	var sb strings.Builder
	sb.WriteString(fmt.Sprintf("--- %s\n+++ %s\n", nameA, nameB))

	maxLen := len(linesA)
	if len(linesB) > maxLen {
		maxLen = len(linesB)
	}

	changed := false
	for i := 0; i < maxLen; i++ {
		lineA := ""
		lineB := ""
		if i < len(linesA) {
			lineA = linesA[i]
		}
		if i < len(linesB) {
			lineB = linesB[i]
		}
		if lineA != lineB {
			changed = true
			if i < len(linesA) {
				sb.WriteString(fmt.Sprintf("-%d: %s\n", i+1, truncateLine(lineA, 200)))
			}
			if i < len(linesB) {
				sb.WriteString(fmt.Sprintf("+%d: %s\n", i+1, truncateLine(lineB, 200)))
			}
		}
	}

	if !changed {
		return ""
	}
	return sb.String()
}
