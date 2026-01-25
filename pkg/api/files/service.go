package files

import (
	"archive/zip"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	s3Client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const maxPreviewBytes = 512 * 1024

var (
	ErrProjectNotFound   = errors.New("project not found")
	ErrNotAuthorized     = errors.New("not authorized to access this project")
	ErrSourceNotFound    = errors.New("source archive not found")
	ErrInvalidPath       = errors.New("invalid file path")
	ErrFileNotFound      = errors.New("file not found")
	ErrUnsupportedSource = errors.New("unsupported source type")
)

type Service struct {
	db *gorm.DB
	s3 *s3Client.Client
}

func NewService(db *gorm.DB, s3 *s3Client.Client) *Service {
	return &Service{db: db, s3: s3}
}

func (s *Service) GetTree(ctx context.Context, projectID, userID uuid.UUID) (*FileTreeResponse, error) {
	project, err := s.authorizeProject(projectID, userID)
	if err != nil {
		return nil, err
	}
	if project.SourceType != models.SourceTypeZipUpload {
		return nil, ErrUnsupportedSource
	}

	zipReader, cleanup, err := s.openProjectZip(ctx, projectID)
	if err != nil {
		return nil, err
	}
	defer cleanup()

	index := buildZipIndex(zipReader.File)
	root, fileCount, dirCount := buildTree(index)

	return &FileTreeResponse{
		Root:       root,
		TotalFiles: fileCount,
		TotalDirs:  dirCount,
	}, nil
}

func (s *Service) GetContent(ctx context.Context, projectID, userID uuid.UUID, filePath string) (*FileContentResponse, error) {
	project, err := s.authorizeProject(projectID, userID)
	if err != nil {
		return nil, err
	}
	if project.SourceType != models.SourceTypeZipUpload {
		return nil, ErrUnsupportedSource
	}

	cleanPath, ok := cleanPathInput(filePath)
	if !ok {
		return nil, ErrInvalidPath
	}

	zipReader, cleanup, err := s.openProjectZip(ctx, projectID)
	if err != nil {
		return nil, err
	}
	defer cleanup()

	index := buildZipIndex(zipReader.File)
	entry, ok := index.files[cleanPath]
	if !ok {
		return nil, ErrFileNotFound
	}
	if entry.FileInfo().IsDir() {
		return nil, ErrFileNotFound
	}

	content, encoding, truncated, isBinary, err := readZipFile(entry, maxPreviewBytes)
	if err != nil {
		return nil, err
	}

	return &FileContentResponse{
		Path:      cleanPath,
		Content:   content,
		Encoding:  encoding,
		Size:      int64(entry.UncompressedSize64),
		Truncated: truncated,
		IsBinary:  isBinary,
	}, nil
}

func (s *Service) authorizeProject(projectID, userID uuid.UUID) (*models.Project, error) {
	var project models.Project
	if err := s.db.First(&project, "id = ?", projectID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProjectNotFound
		}
		return nil, err
	}

	if project.OwnerID != userID && project.Visibility != models.VisibilityPublic {
		return nil, ErrNotAuthorized
	}

	return &project, nil
}

func (s *Service) openProjectZip(ctx context.Context, projectID uuid.UUID) (*zip.ReadCloser, func(), error) {
	objectKey := s3Client.GenerateProjectSourcePath(projectID.String())
	exists, err := s.s3.ObjectExists(ctx, objectKey)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to check source archive: %w", err)
	}
	if !exists {
		return nil, nil, ErrSourceNotFound
	}

	tempDir, err := os.MkdirTemp("", fmt.Sprintf("project-%s-", projectID))
	if err != nil {
		return nil, nil, fmt.Errorf("failed to create temp dir: %w", err)
	}

	cleanup := func() {
		_ = os.RemoveAll(tempDir)
	}

	zipPath := path.Join(tempDir, "source.zip")
	if err := s.s3.DownloadToFile(ctx, objectKey, zipPath); err != nil {
		cleanup()
		return nil, nil, fmt.Errorf("failed to download source archive: %w", err)
	}

	reader, err := zip.OpenReader(zipPath)
	if err != nil {
		cleanup()
		return nil, nil, fmt.Errorf("failed to open source archive: %w", err)
	}

	cleanupWithClose := func() {
		_ = reader.Close()
		cleanup()
	}

	return reader, cleanupWithClose, nil
}

type zipIndex struct {
	files map[string]*zip.File
	paths []zipEntry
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
	index := zipIndex{files: make(map[string]*zip.File), paths: make([]zipEntry, 0, len(entries))}

	for _, entry := range entries {
		relPath := stripPrefix(entry.Path, prefix)
		if relPath == "" {
			continue
		}
		entry.Path = relPath
		index.paths = append(index.paths, entry)
	}

	for _, f := range files {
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
		index.files[relPath] = f
	}

	return index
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

	limit := maxBytes + 1
	limited := &io.LimitedReader{R: rc, N: limit}
	data, err := io.ReadAll(limited)
	if err != nil {
		return "", "", false, false, fmt.Errorf("failed to read file: %w", err)
	}

	truncated := int64(len(data)) > maxBytes
	if truncated {
		data = data[:maxBytes]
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

func isBinaryContent(data []byte) bool {
	for _, b := range data {
		if b == 0 {
			return true
		}
	}
	return false
}
