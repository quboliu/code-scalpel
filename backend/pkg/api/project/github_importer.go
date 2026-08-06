package project

import (
	"archive/zip"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"

	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

const (
	defaultGitHubAPIBase               = "https://api.github.com"
	defaultGitHubArchiveMaxBytes int64 = 100 * 1024 * 1024
	gitHubImportUserAgent              = "code-scalpel-github-importer"
)

var (
	ErrUnsupportedGitHubURL  = errors.New("unsupported github repository url")
	ErrGitHubArchiveTooLarge = errors.New("github source archive exceeds size limit")
)

// SourceImporter imports a remote project source into the canonical source.zip
// object consumed by jobs, file browsing, and generation.
type SourceImporter interface {
	ImportSource(ctx context.Context, projectID uuid.UUID, sourceURL string) error
}

type gitHubObjectStore interface {
	Upload(ctx context.Context, objectKey string, reader io.Reader, size int64, contentType string) error
}

// GitHubSourceImporter downloads public GitHub repository zipballs and stores
// them under projects/{projectID}/source.zip in S3-compatible object storage.
type GitHubSourceImporter struct {
	store    gitHubObjectStore
	client   *http.Client
	apiBase  string
	token    string
	maxBytes int64
}

// NewGitHubSourceImporter creates the production GitHub source importer.
func NewGitHubSourceImporter(store *s3client.Client) *GitHubSourceImporter {
	if store == nil {
		return nil
	}
	return &GitHubSourceImporter{
		store: store,
		client: &http.Client{
			Timeout: 2 * time.Minute,
		},
		apiBase:  defaultGitHubAPIBase,
		token:    strings.TrimSpace(os.Getenv("GITHUB_TOKEN")),
		maxBytes: defaultGitHubArchiveMaxBytes,
	}
}

func newGitHubSourceImporter(store gitHubObjectStore, client *http.Client, apiBase string, maxBytes int64) *GitHubSourceImporter {
	if client == nil {
		client = &http.Client{Timeout: 2 * time.Minute}
	}
	if strings.TrimSpace(apiBase) == "" {
		apiBase = defaultGitHubAPIBase
	}
	if maxBytes <= 0 {
		maxBytes = defaultGitHubArchiveMaxBytes
	}
	return &GitHubSourceImporter{
		store:    store,
		client:   client,
		apiBase:  strings.TrimRight(apiBase, "/"),
		token:    strings.TrimSpace(os.Getenv("GITHUB_TOKEN")),
		maxBytes: maxBytes,
	}
}

// ImportSource downloads the repository zipball and uploads it as the latest
// source archive for the project.
func (g *GitHubSourceImporter) ImportSource(ctx context.Context, projectID uuid.UUID, sourceURL string) error {
	if g == nil || g.store == nil {
		return ErrSourceImportUnavailable
	}

	repo, err := parseGitHubRepoURL(sourceURL)
	if err != nil {
		return err
	}

	ref := repo.Ref
	if ref == "" {
		ref, err = g.defaultBranch(ctx, repo)
		if err != nil {
			return err
		}
	}

	tmpPath, size, err := g.downloadArchive(ctx, repo, ref)
	if err != nil {
		return err
	}
	defer os.Remove(tmpPath)

	if err := validateZipArchive(tmpPath); err != nil {
		return fmt.Errorf("downloaded github archive is not a valid zip: %w", err)
	}

	file, err := os.Open(tmpPath)
	if err != nil {
		return fmt.Errorf("open downloaded github archive: %w", err)
	}
	defer file.Close()

	objectKey := s3client.GenerateProjectSourcePath(projectID.String())
	if err := g.store.Upload(ctx, objectKey, file, size, "application/zip"); err != nil {
		return fmt.Errorf("upload github archive to object storage: %w", err)
	}
	return nil
}

type gitHubRepoRef struct {
	Owner string
	Repo  string
	Ref   string
}

func parseGitHubRepoURL(raw string) (gitHubRepoRef, error) {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil {
		return gitHubRepoRef{}, fmt.Errorf("%w: %v", ErrUnsupportedGitHubURL, err)
	}
	if parsed.Scheme != "https" && parsed.Scheme != "http" {
		return gitHubRepoRef{}, ErrUnsupportedGitHubURL
	}
	if parsed.User != nil {
		return gitHubRepoRef{}, ErrUnsupportedGitHubURL
	}

	host := strings.ToLower(parsed.Hostname())
	if host == "www.github.com" {
		host = "github.com"
	}
	if host != "github.com" {
		return gitHubRepoRef{}, ErrUnsupportedGitHubURL
	}

	parts := strings.Split(strings.Trim(parsed.Path, "/"), "/")
	if len(parts) < 2 {
		return gitHubRepoRef{}, ErrUnsupportedGitHubURL
	}

	owner := parts[0]
	repo := strings.TrimSuffix(parts[1], ".git")
	if !validGitHubPathComponent(owner) || !validGitHubPathComponent(repo) {
		return gitHubRepoRef{}, ErrUnsupportedGitHubURL
	}

	ref := ""
	if len(parts) >= 4 && parts[2] == "tree" {
		refParts := parts[3:]
		for _, part := range refParts {
			if part == "" || part == "." || part == ".." {
				return gitHubRepoRef{}, ErrUnsupportedGitHubURL
			}
		}
		ref = strings.Join(refParts, "/")
	}

	return gitHubRepoRef{Owner: owner, Repo: repo, Ref: ref}, nil
}

func validGitHubPathComponent(value string) bool {
	if value == "" || value == "." || value == ".." {
		return false
	}
	for _, r := range value {
		switch {
		case r >= 'a' && r <= 'z':
		case r >= 'A' && r <= 'Z':
		case r >= '0' && r <= '9':
		case r == '-', r == '_', r == '.':
		default:
			return false
		}
	}
	return true
}

func (g *GitHubSourceImporter) defaultBranch(ctx context.Context, repo gitHubRepoRef) (string, error) {
	endpoint := fmt.Sprintf("%s/repos/%s/%s", strings.TrimRight(g.apiBase, "/"), url.PathEscape(repo.Owner), url.PathEscape(repo.Repo))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return "", err
	}
	g.decorateGitHubRequest(req)

	resp, err := g.client.Do(req)
	if err != nil {
		return "", fmt.Errorf("github metadata request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("github metadata request failed: %s", resp.Status)
	}

	var body struct {
		DefaultBranch string `json:"default_branch"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&body); err != nil {
		return "", fmt.Errorf("decode github metadata: %w", err)
	}
	if strings.TrimSpace(body.DefaultBranch) == "" {
		return "", errors.New("github metadata did not include default_branch")
	}
	return body.DefaultBranch, nil
}

func (g *GitHubSourceImporter) downloadArchive(ctx context.Context, repo gitHubRepoRef, ref string) (string, int64, error) {
	endpoint := fmt.Sprintf("%s/repos/%s/%s/zipball/%s",
		strings.TrimRight(g.apiBase, "/"),
		url.PathEscape(repo.Owner),
		url.PathEscape(repo.Repo),
		url.PathEscape(ref),
	)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return "", 0, err
	}
	g.decorateGitHubRequest(req)

	resp, err := g.client.Do(req)
	if err != nil {
		return "", 0, fmt.Errorf("github archive download failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", 0, fmt.Errorf("github archive download failed: %s", resp.Status)
	}
	if resp.ContentLength > g.maxBytes {
		return "", 0, ErrGitHubArchiveTooLarge
	}

	tmp, err := os.CreateTemp("", "code-scalpel-github-*.zip")
	if err != nil {
		return "", 0, fmt.Errorf("create temporary archive file: %w", err)
	}
	tmpPath := tmp.Name()
	defer tmp.Close()

	written, err := io.Copy(tmp, io.LimitReader(resp.Body, g.maxBytes+1))
	if err != nil {
		_ = os.Remove(tmpPath)
		return "", 0, fmt.Errorf("read github archive: %w", err)
	}
	if written > g.maxBytes {
		_ = os.Remove(tmpPath)
		return "", 0, ErrGitHubArchiveTooLarge
	}
	if written == 0 {
		_ = os.Remove(tmpPath)
		return "", 0, errors.New("github archive download was empty")
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", 0, fmt.Errorf("flush temporary archive file: %w", err)
	}

	return tmpPath, written, nil
}

func (g *GitHubSourceImporter) decorateGitHubRequest(req *http.Request) {
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", gitHubImportUserAgent)
	if g.token != "" {
		req.Header.Set("Authorization", "Bearer "+g.token)
	}
}

func validateZipArchive(path string) error {
	reader, err := zip.OpenReader(path)
	if err != nil {
		return err
	}
	return reader.Close()
}
