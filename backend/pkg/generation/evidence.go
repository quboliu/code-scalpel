package generation

import (
	"archive/zip"
	"context"
	"fmt"
	"io"
	"os"
	"path"
	"strings"
	"unicode/utf8"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const (
	maxEvidenceFiles       = 4
	maxEvidencePreviewSize = 64 * 1024
	maxEvidenceSnippetLine = 40
	maxEvidenceSnippetRune = 1800
)

type evidenceSnippet struct {
	FilePath    string
	Title       string
	Reason      string
	Excerpt     string
	StartLine   int
	EndLine     int
	Score       float64
	Truncated   bool
	Language    string
	SourceKinds []string
}

type evidenceBundle struct {
	Snippets      []evidenceSnippet
	CandidateHits int
	Error         string
}

func (b evidenceBundle) Empty() bool {
	return len(b.Snippets) == 0
}

func evidenceSnippetCount(bundle *evidenceBundle) int {
	if bundle == nil {
		return 0
	}
	return len(bundle.Snippets)
}

func evidenceCandidateCount(bundle *evidenceBundle) int {
	if bundle == nil {
		return 0
	}
	return bundle.CandidateHits
}

func (b evidenceBundle) promptPayload() []map[string]any {
	items := make([]map[string]any, 0, len(b.Snippets))
	for i := range b.Snippets {
		snippet := b.Snippets[i]
		items = append(items, map[string]any{
			"file_path":    snippet.FilePath,
			"title":        snippet.Title,
			"reason":       snippet.Reason,
			"start_line":   snippet.StartLine,
			"end_line":     snippet.EndLine,
			"score":        snippet.Score,
			"source_kinds": snippet.SourceKinds,
			"excerpt":      snippet.Excerpt,
		})
	}
	return items
}

type evidenceCandidate struct {
	FilePath    string
	Title       string
	Reason      string
	Score       float64
	SourceKinds []string
}

func buildEvidenceBundle(ctx context.Context, execData *executionData, insights *graphInsightsSnapshot, s3 *s3client.Client) (*evidenceBundle, error) {
	if execData == nil || insights == nil || s3 == nil {
		return &evidenceBundle{}, nil
	}
	if execData.Project.SourceType != models.SourceTypeZipUpload {
		return &evidenceBundle{}, nil
	}

	candidates := rankEvidenceCandidates(insights)
	if len(candidates) == 0 {
		return &evidenceBundle{}, nil
	}
	bundle := &evidenceBundle{CandidateHits: len(candidates)}

	reader, cleanup, err := openProjectArchive(ctx, s3, execData.Project.ID.String())
	if err != nil {
		bundle.Error = err.Error()
		return bundle, nil
	}
	defer cleanup()

	index := buildEvidenceZipIndex(reader.File)
	for _, candidate := range candidates {
		entry, ok := resolveEvidenceEntry(index, candidate.FilePath)
		if !ok || entry.IsDir || entry.Index < 0 || entry.Index >= len(reader.File) {
			continue
		}

		content, isBinary, err := readEvidenceZipFile(reader.File[entry.Index], maxEvidencePreviewSize)
		if err != nil || isBinary {
			continue
		}

		excerpt, startLine, endLine, truncated := buildSnippetExcerpt(content, maxEvidenceSnippetLine, maxEvidenceSnippetRune)
		if strings.TrimSpace(excerpt) == "" {
			continue
		}

		bundle.Snippets = append(bundle.Snippets, evidenceSnippet{
			FilePath:    candidate.FilePath,
			Title:       candidate.Title,
			Reason:      candidate.Reason,
			Excerpt:     excerpt,
			StartLine:   startLine,
			EndLine:     endLine,
			Score:       candidate.Score,
			Truncated:   truncated,
			Language:    strings.TrimSpace(execData.Project.Language),
			SourceKinds: candidate.SourceKinds,
		})

		if len(bundle.Snippets) >= maxEvidenceFiles {
			break
		}
	}

	return bundle, nil
}

func rankEvidenceCandidates(insights *graphInsightsSnapshot) []evidenceCandidate {
	if insights == nil {
		return nil
	}

	indexed := make(map[string]*evidenceCandidate)
	order := make([]string, 0)

	appendCandidate := func(kind, filePath, title, reason string, score int) {
		filePath = normalizeEvidencePath(filePath)
		if filePath == "" {
			return
		}

		current, ok := indexed[filePath]
		if !ok {
			current = &evidenceCandidate{
				FilePath:    filePath,
				Title:       title,
				Reason:      reason,
				Score:       float64(score),
				SourceKinds: []string{kind},
			}
			indexed[filePath] = current
			order = append(order, filePath)
			return
		}

		if float64(score) > current.Score {
			current.Score = float64(score)
		}
		if current.Title == "" && title != "" {
			current.Title = title
		}
		if current.Reason == "" && reason != "" {
			current.Reason = reason
		}
		if !containsString(current.SourceKinds, kind) {
			current.SourceKinds = append(current.SourceKinds, kind)
		}
	}

	for _, item := range limitHotspots(insights.HotFiles, maxEvidenceFiles*2) {
		appendCandidate("hot_file", item.File, item.Name, "top hot file from graph insights", item.Score)
	}
	for _, item := range limitHotspots(insights.EntryFunctions, maxEvidenceFiles*2) {
		title := item.Name
		if title == "" {
			title = item.QualifiedName
		}
		appendCandidate("entry_function", item.File, title, "entry function file from graph insights", item.Score)
	}
	for _, item := range limitHotspots(insights.HotFunctions, maxEvidenceFiles*2) {
		title := item.Name
		if title == "" {
			title = item.QualifiedName
		}
		appendCandidate("hot_function", item.File, title, "hot function file from graph insights", item.Score)
	}

	candidates := make([]evidenceCandidate, 0, len(order))
	for _, filePath := range order {
		candidates = append(candidates, *indexed[filePath])
	}

	sortEvidenceCandidates(candidates)
	if len(candidates) > maxEvidenceFiles*2 {
		candidates = candidates[:maxEvidenceFiles*2]
	}
	return candidates
}

func sortEvidenceCandidates(items []evidenceCandidate) {
	for i := 0; i < len(items); i++ {
		for j := i + 1; j < len(items); j++ {
			if items[j].Score > items[i].Score || (items[j].Score == items[i].Score && items[j].FilePath < items[i].FilePath) {
				items[i], items[j] = items[j], items[i]
			}
		}
	}
}

type evidenceZipFileEntry struct {
	Index int
	IsDir bool
}

func openProjectArchive(ctx context.Context, s3 *s3client.Client, projectID string) (*zip.ReadCloser, func(), error) {
	objectKey := s3client.GenerateProjectSourcePath(projectID)
	exists, err := s3.ObjectExists(ctx, objectKey)
	if err != nil {
		return nil, func() {}, err
	}
	if !exists {
		return nil, func() {}, fmt.Errorf("source archive not found")
	}

	tempDir, err := os.MkdirTemp("", fmt.Sprintf("generation-evidence-%s-", projectID))
	if err != nil {
		return nil, func() {}, err
	}

	zipPath := path.Join(tempDir, "source.zip")
	if err := s3.DownloadToFile(ctx, objectKey, zipPath); err != nil {
		_ = os.RemoveAll(tempDir)
		return nil, func() {}, err
	}

	reader, err := zip.OpenReader(zipPath)
	if err != nil {
		_ = os.RemoveAll(tempDir)
		return nil, func() {}, err
	}

	cleanup := func() {
		_ = reader.Close()
		_ = os.RemoveAll(tempDir)
	}
	return reader, cleanup, nil
}

func buildEvidenceZipIndex(files []*zip.File) map[string]evidenceZipFileEntry {
	paths := make([]string, 0, len(files))
	for _, f := range files {
		if clean, ok := cleanEvidenceZipName(f.Name); ok {
			paths = append(paths, clean)
		}
	}

	prefix := detectEvidenceRootPrefix(paths)
	index := make(map[string]evidenceZipFileEntry, len(files))
	for idx, f := range files {
		clean, ok := cleanEvidenceZipName(f.Name)
		if !ok {
			continue
		}
		relPath := stripEvidencePrefix(clean, prefix)
		if relPath == "" {
			continue
		}
		index[relPath] = evidenceZipFileEntry{
			Index: idx,
			IsDir: f.FileInfo().IsDir() || strings.HasSuffix(f.Name, "/"),
		}
	}
	return index
}

func cleanEvidenceZipName(name string) (string, bool) {
	clean := strings.ReplaceAll(name, "\\", "/")
	clean = strings.TrimPrefix(clean, "./")
	clean = strings.TrimPrefix(clean, "/")
	clean = path.Clean(clean)
	if clean == "." || clean == "" || clean == ".." || strings.HasPrefix(clean, "../") {
		return "", false
	}
	if strings.HasPrefix(clean, "__MACOSX/") || clean == "__MACOSX" {
		return "", false
	}
	if strings.HasSuffix(strings.ToLower(clean), ".ds_store") {
		return "", false
	}
	return clean, true
}

func detectEvidenceRootPrefix(paths []string) string {
	prefix := ""
	for _, p := range paths {
		parts := strings.Split(p, "/")
		if len(parts) == 0 || parts[0] == "" {
			return ""
		}
		if prefix == "" {
			prefix = parts[0]
			continue
		}
		if prefix != parts[0] {
			return ""
		}
	}
	return prefix
}

func stripEvidencePrefix(name, prefix string) string {
	if prefix == "" {
		return name
	}
	if name == prefix {
		return ""
	}
	if strings.HasPrefix(name, prefix+"/") {
		return strings.TrimPrefix(name, prefix+"/")
	}
	return name
}

func readEvidenceZipFile(file *zip.File, maxBytes int64) (string, bool, error) {
	rc, err := file.Open()
	if err != nil {
		return "", false, err
	}
	defer rc.Close()

	limited := &io.LimitedReader{R: rc, N: maxBytes + 1}
	data, err := io.ReadAll(limited)
	if err != nil {
		return "", false, err
	}
	if int64(len(data)) > maxBytes {
		data = data[:maxBytes]
	}

	if !utf8.Valid(data) || isEvidenceBinary(data) {
		return "", true, nil
	}
	return string(data), false, nil
}

func isEvidenceBinary(data []byte) bool {
	for _, b := range data {
		if b == 0 {
			return true
		}
	}
	return false
}

func buildSnippetExcerpt(content string, maxLines, maxRunes int) (string, int, int, bool) {
	lines := strings.Split(content, "\n")
	start := 0
	for start < len(lines) && strings.TrimSpace(lines[start]) == "" {
		start++
	}
	if start >= len(lines) {
		return "", 0, 0, false
	}

	end := start + maxLines
	if end > len(lines) {
		end = len(lines)
	}
	excerpt := strings.Join(lines[start:end], "\n")
	truncated := end < len(lines)

	runes := []rune(excerpt)
	if len(runes) > maxRunes {
		excerpt = strings.TrimSpace(string(runes[:maxRunes])) + "\n..."
		truncated = true
	}

	return strings.TrimSpace(excerpt), start + 1, end, truncated
}

func normalizeEvidencePath(filePath string) string {
	filePath = strings.TrimSpace(strings.ReplaceAll(filePath, "\\", "/"))
	filePath = trimEvidenceLocationSuffix(filePath)
	filePath = strings.TrimPrefix(filePath, "/")
	filePath = strings.TrimPrefix(filePath, "./")
	filePath = path.Clean(filePath)
	if filePath == "." || filePath == "" || filePath == ".." || strings.HasPrefix(filePath, "../") {
		return ""
	}
	if idx := strings.Index(filePath, "/src/"); idx >= 0 {
		return strings.TrimPrefix(filePath[idx+1:], "./")
	}
	return filePath
}

func containsString(items []string, target string) bool {
	for _, item := range items {
		if item == target {
			return true
		}
	}
	return false
}

func trimEvidenceLocationSuffix(filePath string) string {
	trimmed := strings.TrimSpace(filePath)
	parts := strings.Split(trimmed, ":")
	if len(parts) < 2 {
		return trimmed
	}

	for len(parts) > 1 {
		last := parts[len(parts)-1]
		if !isDigits(last) {
			break
		}
		parts = parts[:len(parts)-1]
	}
	return strings.Join(parts, ":")
}

func isDigits(value string) bool {
	if value == "" {
		return false
	}
	for _, r := range value {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

func resolveEvidenceEntry(index map[string]evidenceZipFileEntry, candidatePath string) (evidenceZipFileEntry, bool) {
	if entry, ok := index[candidatePath]; ok {
		return entry, true
	}

	bestPath := ""
	for pathKey, entry := range index {
		if entry.IsDir {
			continue
		}
		if strings.HasSuffix(pathKey, "/"+candidatePath) || strings.HasSuffix(pathKey, candidatePath) {
			if bestPath == "" || len(pathKey) < len(bestPath) {
				bestPath = pathKey
			}
		}
	}
	if bestPath == "" {
		return evidenceZipFileEntry{}, false
	}
	return index[bestPath], true
}
