package files

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/metrics"
	s3Client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const maxPreviewBytes = 512 * 1024

const (
	filesCacheTTL             = 2 * time.Minute
	filesCacheCleanupInterval = 5 * time.Minute
	decompilerTimeout         = 10 * time.Second
)

var (
	ErrProjectNotFound   = errors.New("project not found")
	ErrNotAuthorized     = errors.New("not authorized to access this project")
	ErrSourceNotFound    = errors.New("source archive not found")
	ErrInvalidPath       = errors.New("invalid file path")
	ErrFileNotFound      = errors.New("file not found")
	ErrUnsupportedSource = errors.New("unsupported source type")

	decompilerHTTPClient = &http.Client{Timeout: decompilerTimeout}
)

type Service struct {
	repo Repository
	s3   *s3Client.Client

	mu            sync.Mutex
	projectCache  map[uuid.UUID]*projectArchiveCache
	lastCleanupAt time.Time
}

func NewService(repo Repository, s3 *s3Client.Client) *Service {
	return &Service{
		repo:         repo,
		s3:           s3,
		projectCache: make(map[uuid.UUID]*projectArchiveCache),
	}
}

func (s *Service) GetTree(ctx context.Context, projectID, userID uuid.UUID) (*FileTreeResponse, error) {
	project, err := s.authorizeProject(ctx, projectID, userID)
	if err != nil {
		return nil, err
	}
	if !supportsSourceArchive(project.SourceType) {
		return nil, ErrUnsupportedSource
	}

	cacheEntry, archiveHit, err := s.getProjectArchive(ctx, projectID)
	if err != nil {
		return nil, err
	}
	if archiveHit {
		metrics.FilesCacheRequestsTotal.WithLabelValues("tree", "hit").Inc()
	} else {
		metrics.FilesCacheRequestsTotal.WithLabelValues("tree", "miss").Inc()
	}
	response := cacheEntry.treeResponse
	return &response, nil
}

func (s *Service) GetContent(ctx context.Context, projectID, userID uuid.UUID, filePath string) (*FileContentResponse, error) {
	project, err := s.authorizeProject(ctx, projectID, userID)
	if err != nil {
		return nil, err
	}
	if !supportsSourceArchive(project.SourceType) {
		return nil, ErrUnsupportedSource
	}

	cleanPath, ok := cleanPathInput(filePath)
	if !ok {
		return nil, ErrInvalidPath
	}

	cacheEntry, _, err := s.getProjectArchive(ctx, projectID)
	if err != nil {
		return nil, err
	}

	if resp, ok := cacheEntry.contentCache[cleanPath]; ok {
		metrics.FilesCacheRequestsTotal.WithLabelValues("content", "hit").Inc()
		cached := resp
		return &cached, nil
	}
	metrics.FilesCacheRequestsTotal.WithLabelValues("content", "miss").Inc()

	entry, ok := cacheEntry.index.files[cleanPath]
	if !ok {
		return nil, ErrFileNotFound
	}
	if entry.IsDir {
		return nil, ErrFileNotFound
	}

	zipReader, err := zip.OpenReader(cacheEntry.zipPath)
	if err != nil {
		return nil, fmt.Errorf("failed to open cached source archive: %w", err)
	}
	defer func() {
		_ = zipReader.Close()
	}()

	if entry.Index < 0 || entry.Index >= len(zipReader.File) {
		return nil, ErrFileNotFound
	}

	content, encoding, truncated, isBinary, err := readZipFile(zipReader.File[entry.Index], maxPreviewBytes)
	if err != nil {
		return nil, err
	}

	response := FileContentResponse{
		Name:      filepath.Base(cleanPath),
		Extension: strings.ToLower(path.Ext(cleanPath)),
		Path:      cleanPath,
		Content:   content,
		Encoding:  encoding,
		Size:      entry.Size,
		LineCount: countLines(content, isBinary),
		Truncated: truncated,
		IsBinary:  isBinary,
	}

	if response.Extension == ".class" {
		if decompiled, decompiledTruncated, ok := decompileClassFile(ctx, zipReader.File[entry.Index]); ok {
			response.Content = decompiled
			response.Encoding = "utf-8"
			response.Extension = ".java"
			response.LineCount = countLines(decompiled, false)
			response.Truncated = decompiledTruncated
			response.IsBinary = false
			response.Decompiled = true
		}
	}

	s.mu.Lock()
	if current, ok := s.projectCache[projectID]; ok && current == cacheEntry && current.expiresAt.After(time.Now()) {
		current.contentCache[cleanPath] = response
	}
	s.mu.Unlock()

	return &response, nil
}

func decompileClassFile(ctx context.Context, file *zip.File) (string, bool, bool) {
	decompilerURL := strings.TrimSpace(os.Getenv("DECOMPILER_URL"))
	if decompilerURL == "" {
		return "", false, false
	}

	data, _, err := readZipFileBytes(file, 0)
	if err != nil {
		return "", false, false
	}

	javaSource, truncated, err := requestDecompile(ctx, decompilerURL, data)
	if err != nil || strings.TrimSpace(javaSource) == "" {
		return "", false, false
	}
	return javaSource, truncated, true
}

func requestDecompile(ctx context.Context, baseURL string, classBytes []byte) (string, bool, error) {
	endpoint := strings.TrimRight(baseURL, "/") + "/decompile"
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(classBytes))
	if err != nil {
		return "", false, err
	}
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("Accept", "text/plain")

	resp, err := decompilerHTTPClient.Do(req)
	if err != nil {
		return "", false, err
	}
	defer resp.Body.Close()

	body, err := io.ReadAll(io.LimitReader(resp.Body, maxPreviewBytes+1))
	if err != nil {
		return "", false, err
	}
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		return "", false, fmt.Errorf("decompiler returned %s: %s", resp.Status, strings.TrimSpace(string(body)))
	}
	truncated := len(body) > maxPreviewBytes
	if len(body) > maxPreviewBytes {
		body = body[:maxPreviewBytes]
	}
	if !utf8.Valid(body) {
		return "", false, fmt.Errorf("decompiler returned non-utf8 content")
	}
	return string(body), truncated, nil
}

// GetContentByProjectID retrieves raw file content (UTF-8 text only) for internal use.
// Unlike GetContent, this does not require user authorization and returns plain text.
func (s *Service) GetContentByProjectID(ctx context.Context, projectIDStr, filePath string) (string, error) {
	projectID, err := uuid.Parse(projectIDStr)
	if err != nil {
		return "", fmt.Errorf("invalid project ID: %w", err)
	}

	cleanPath, ok := cleanPathInput(filePath)
	if !ok {
		return "", ErrInvalidPath
	}

	cacheEntry, _, err := s.getProjectArchive(ctx, projectID)
	if err != nil {
		return "", err
	}

	if resp, ok := cacheEntry.contentCache[cleanPath]; ok {
		if resp.IsBinary {
			return "", fmt.Errorf("binary file")
		}
		return resp.Content, nil
	}

	entry, ok := cacheEntry.index.files[cleanPath]
	if !ok {
		return "", ErrFileNotFound
	}
	if entry.IsDir {
		return "", ErrFileNotFound
	}

	zipReader, err := zip.OpenReader(cacheEntry.zipPath)
	if err != nil {
		return "", fmt.Errorf("failed to open cached source archive: %w", err)
	}
	defer func() { _ = zipReader.Close() }()

	if entry.Index < 0 || entry.Index >= len(zipReader.File) {
		return "", ErrFileNotFound
	}

	content, _, _, isBinary, err := readZipFile(zipReader.File[entry.Index], maxPreviewBytes)
	if err != nil {
		return "", err
	}
	if isBinary {
		return "", fmt.Errorf("binary file")
	}

	return content, nil
}

// GetTreeFlat returns a flat file list for agent tools (no auth check).
// Implements tools.FileTreeProvider.
func (s *Service) GetTreeFlat(ctx context.Context, projectIDStr string) ([]FlatFileEntry, int, int, error) {
	projectID, err := uuid.Parse(projectIDStr)
	if err != nil {
		return nil, 0, 0, fmt.Errorf("invalid project ID: %w", err)
	}

	cacheEntry, _, err := s.getProjectArchive(ctx, projectID)
	if err != nil {
		return nil, 0, 0, err
	}

	var files []FlatFileEntry
	flattenTree(cacheEntry.treeResponse.Root, &files)
	return files, cacheEntry.treeResponse.TotalFiles, cacheEntry.treeResponse.TotalDirs, nil
}

// FlatFileEntry is a single file or directory entry.
type FlatFileEntry struct {
	Path  string `json:"path"`
	Name  string `json:"name"`
	IsDir bool   `json:"is_dir"`
	Size  int64  `json:"size"`
}

func flattenTree(node FileNode, out *[]FlatFileEntry) {
	if node.Path != "" {
		*out = append(*out, FlatFileEntry{
			Path: node.Path, Name: node.Name,
			IsDir: node.Type == "dir", Size: node.Size,
		})
	}
	for _, child := range node.Children {
		flattenTree(child, out)
	}
}

// InvalidateProject removes cached archive, tree, and content for a project.
func (s *Service) InvalidateProject(projectID uuid.UUID) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if entry, ok := s.projectCache[projectID]; ok {
		delete(s.projectCache, projectID)
		entry.cleanup()
	}
}

func (s *Service) authorizeProject(ctx context.Context, projectID, userID uuid.UUID) (*models.Project, error) {
	project, err := s.repo.FindProjectByID(ctx, projectID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	if !assets.CanRead(userID, project.OwnerID, project.Visibility == models.VisibilityPublic) {
		return nil, ErrNotAuthorized
	}

	return project, nil
}

func supportsSourceArchive(sourceType models.SourceType) bool {
	return sourceType == models.SourceTypeZipUpload || sourceType == models.SourceTypeGitURL
}

func (s *Service) openProjectZip(ctx context.Context, projectID uuid.UUID) (*zip.ReadCloser, string, string, func(), error) {
	objectKey := s3Client.GenerateProjectSourcePath(projectID.String())
	exists, err := s.s3.ObjectExists(ctx, objectKey)
	if err != nil {
		return nil, "", "", nil, fmt.Errorf("failed to check source archive: %w", err)
	}
	if !exists {
		return nil, "", "", nil, ErrSourceNotFound
	}

	tempDir, err := os.MkdirTemp("", fmt.Sprintf("project-%s-", projectID))
	if err != nil {
		return nil, "", "", nil, fmt.Errorf("failed to create temp dir: %w", err)
	}

	cleanup := func() {
		_ = os.RemoveAll(tempDir)
	}

	zipPath := path.Join(tempDir, "source.zip")
	if err := s.s3.DownloadToFile(ctx, objectKey, zipPath); err != nil {
		cleanup()
		return nil, "", "", nil, fmt.Errorf("failed to download source archive: %w", err)
	}

	reader, err := zip.OpenReader(zipPath)
	if err != nil {
		cleanup()
		return nil, "", "", nil, fmt.Errorf("failed to open source archive: %w", err)
	}

	cleanupWithClose := func() {
		_ = reader.Close()
		cleanup()
	}

	return reader, zipPath, tempDir, cleanupWithClose, nil
}

type zipIndex struct {
	files map[string]zipFileEntry
	paths []zipEntry
}

type zipFileEntry struct {
	Index   int
	ZipName string
	Size    int64
	IsDir   bool
}

type zipEntry struct {
	Path  string
	IsDir bool
	Size  int64
}

func buildZipIndex(files []*zip.File) zipIndex {
	entries := make([]zipEntry, 0, len(files))
	pathsForPrefix := make([]string, 0, len(files))
	for _, f := range files {
		name, ok := cleanZipName(f.Name)
		if !ok {
			continue
		}
		isDir := f.FileInfo().IsDir() || strings.HasSuffix(f.Name, "/")
		entries = append(entries, zipEntry{Path: name, IsDir: isDir, Size: int64(f.UncompressedSize64)})
		pathsForPrefix = append(pathsForPrefix, name)
	}

	prefix := detectRootPrefix(pathsForPrefix)
	index := zipIndex{files: make(map[string]zipFileEntry), paths: make([]zipEntry, 0, len(entries))}

	for _, entry := range entries {
		relPath := stripPrefix(entry.Path, prefix)
		if relPath == "" {
			continue
		}
		entry.Path = relPath
		index.paths = append(index.paths, entry)
	}

	for idx, f := range files {
		name, ok := cleanZipName(f.Name)
		if !ok {
			continue
		}
		relPath := stripPrefix(name, prefix)
		if relPath == "" {
			continue
		}
		if f.FileInfo().IsDir() {
			continue
		}
		index.files[relPath] = zipFileEntry{
			Index:   idx,
			ZipName: f.Name,
			Size:    int64(f.UncompressedSize64),
			IsDir:   false,
		}
	}

	return index
}

type projectArchiveCache struct {
	zipPath      string
	tempDir      string
	index        zipIndex
	treeResponse FileTreeResponse
	contentCache map[string]FileContentResponse
	expiresAt    time.Time
}

func (e *projectArchiveCache) cleanup() {
	if e == nil {
		return
	}
	_ = os.RemoveAll(e.tempDir)
}

func (s *Service) getProjectArchive(ctx context.Context, projectID uuid.UUID) (*projectArchiveCache, bool, error) {
	now := time.Now()

	s.mu.Lock()
	s.cleanupExpiredLocked(now)
	if entry, ok := s.projectCache[projectID]; ok && entry.expiresAt.After(now) {
		metrics.FilesCacheRequestsTotal.WithLabelValues("archive", "hit").Inc()
		s.mu.Unlock()
		return entry, true, nil
	}
	metrics.FilesCacheRequestsTotal.WithLabelValues("archive", "miss").Inc()
	s.mu.Unlock()

	entry, err := s.buildProjectArchive(ctx, projectID, now)
	if err != nil {
		return nil, false, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	s.cleanupExpiredLocked(time.Now())
	if current, ok := s.projectCache[projectID]; ok && current.expiresAt.After(time.Now()) {
		entry.cleanup()
		metrics.FilesCacheRequestsTotal.WithLabelValues("archive", "hit").Inc()
		return current, true, nil
	}
	s.projectCache[projectID] = entry
	return entry, false, nil
}

func (s *Service) buildProjectArchive(ctx context.Context, projectID uuid.UUID, now time.Time) (*projectArchiveCache, error) {
	zipReader, zipPath, tempDir, cleanup, err := s.openProjectZip(ctx, projectID)
	if err != nil {
		return nil, err
	}

	index := buildZipIndex(zipReader.File)
	root, fileCount, dirCount := buildTree(index)
	cacheEntry := &projectArchiveCache{
		zipPath:      zipPath,
		tempDir:      tempDir,
		index:        index,
		treeResponse: FileTreeResponse{Root: root, TotalFiles: fileCount, TotalDirs: dirCount},
		contentCache: make(map[string]FileContentResponse),
		expiresAt:    now.Add(filesCacheTTL),
	}

	_ = zipReader.Close()
	_ = cleanup
	return cacheEntry, nil
}

func (s *Service) cleanupExpiredLocked(now time.Time) {
	if now.Sub(s.lastCleanupAt) < filesCacheCleanupInterval {
		return
	}
	for projectID, entry := range s.projectCache {
		if entry.expiresAt.After(now) {
			continue
		}
		delete(s.projectCache, projectID)
		entry.cleanup()
	}
	s.lastCleanupAt = now
}

func buildTree(index zipIndex) (FileNode, int, int) {
	root := &nodeBuilder{node: FileNode{Name: "", Path: "", Type: "dir"}, children: map[string]*nodeBuilder{}}
	fileCount := 0
	dirCount := 0

	for _, entry := range index.paths {
		if entry.Path == "" {
			continue
		}
		parts := strings.Split(entry.Path, "/")
		current := root
		currentPath := ""
		for i, part := range parts {
			if part == "" {
				continue
			}
			if currentPath == "" {
				currentPath = part
			} else {
				currentPath = currentPath + "/" + part
			}

			child, ok := current.children[part]
			isLeaf := i == len(parts)-1
			if !ok {
				nodeType := "dir"
				if isLeaf && !entry.IsDir {
					nodeType = "file"
				}
				child = &nodeBuilder{
					node: FileNode{
						Name: part,
						Path: currentPath,
						Type: nodeType,
						Size: entry.Size,
					},
					children: map[string]*nodeBuilder{},
				}
				current.children[part] = child
				if nodeType == "file" {
					fileCount++
				} else {
					dirCount++
				}
			} else if isLeaf && !entry.IsDir {
				child.node.Type = "file"
				child.node.Size = entry.Size
			}
			current = child
		}
	}

	return root.toNode(), fileCount, dirCount
}

type nodeBuilder struct {
	node     FileNode
	children map[string]*nodeBuilder
}

func (n *nodeBuilder) toNode() FileNode {
	if len(n.children) == 0 {
		return n.node
	}

	children := make([]*nodeBuilder, 0, len(n.children))
	for _, child := range n.children {
		children = append(children, child)
	}

	sort.Slice(children, func(i, j int) bool {
		if children[i].node.Type != children[j].node.Type {
			return children[i].node.Type == "dir"
		}
		return strings.ToLower(children[i].node.Name) < strings.ToLower(children[j].node.Name)
	})

	result := n.node
	result.Children = make([]FileNode, 0, len(children))
	for _, child := range children {
		result.Children = append(result.Children, child.toNode())
	}

	return result
}

func cleanZipName(name string) (string, bool) {
	clean := strings.ReplaceAll(name, "\\", "/")
	clean = strings.TrimPrefix(clean, "./")
	clean = strings.TrimPrefix(clean, "/")
	clean = path.Clean(clean)
	if clean == "." || clean == "" {
		return "", false
	}
	if strings.HasPrefix(clean, "../") || clean == ".." {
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

func detectRootPrefix(paths []string) string {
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

func stripPrefix(name, prefix string) string {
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

func cleanPathInput(p string) (string, bool) {
	clean := strings.TrimSpace(p)
	if clean == "" {
		return "", false
	}
	clean = strings.ReplaceAll(clean, "\\", "/")
	clean = strings.TrimPrefix(clean, "/")
	clean = strings.TrimPrefix(clean, "./")
	clean = path.Clean(clean)
	if clean == "." || clean == "" {
		return "", false
	}
	if strings.HasPrefix(clean, "../") || clean == ".." {
		return "", false
	}
	return clean, true
}

func readZipFile(file *zip.File, maxBytes int64) (string, string, bool, bool, error) {
	rc, err := file.Open()
	if err != nil {
		return "", "", false, false, fmt.Errorf("failed to open file: %w", err)
	}
	defer rc.Close()

	data, truncated, err := readAllWithLimit(rc, maxBytes)
	if err != nil {
		return "", "", false, false, fmt.Errorf("failed to read file: %w", err)
	}

	isBinary := isBinaryContent(data)
	if isBinary {
		return base64.StdEncoding.EncodeToString(data), "base64", truncated, true, nil
	}

	if !utf8.Valid(data) {
		return base64.StdEncoding.EncodeToString(data), "base64", truncated, true, nil
	}

	return string(data), "utf-8", truncated, false, nil
}

func readZipFileBytes(file *zip.File, maxBytes int64) ([]byte, bool, error) {
	rc, err := file.Open()
	if err != nil {
		return nil, false, fmt.Errorf("failed to open file: %w", err)
	}
	defer rc.Close()

	data, truncated, err := readAllWithLimit(rc, maxBytes)
	if err != nil {
		return nil, false, fmt.Errorf("failed to read file: %w", err)
	}
	return data, truncated, nil
}

func readAllWithLimit(r io.Reader, maxBytes int64) ([]byte, bool, error) {
	if maxBytes <= 0 {
		data, err := io.ReadAll(r)
		return data, false, err
	}

	limited := &io.LimitedReader{R: r, N: maxBytes + 1}
	data, err := io.ReadAll(limited)
	if err != nil {
		return nil, false, err
	}

	truncated := int64(len(data)) > maxBytes
	if truncated {
		data = data[:maxBytes]
	}
	return data, truncated, nil
}

func isBinaryContent(data []byte) bool {
	for _, b := range data {
		if b == 0 {
			return true
		}
	}
	return false
}

func countLines(content string, isBinary bool) int {
	if isBinary || content == "" {
		return 0
	}
	return strings.Count(content, "\n") + 1
}
