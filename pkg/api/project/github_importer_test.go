package project

import (
	"archive/zip"
	"bytes"
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"

	s3client "github.com/quboliu/code-scalpel/backend/pkg/storage/s3"
)

type fakeGitHubObjectStore struct {
	key         string
	contentType string
	data        []byte
}

func (f *fakeGitHubObjectStore) Upload(_ context.Context, objectKey string, reader io.Reader, _ int64, contentType string) error {
	data, err := io.ReadAll(reader)
	if err != nil {
		return err
	}
	f.key = objectKey
	f.contentType = contentType
	f.data = data
	return nil
}

func TestParseGitHubRepoURL(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		want gitHubRepoRef
	}{
		{
			name: "repository",
			raw:  "https://github.com/gin-gonic/gin",
			want: gitHubRepoRef{Owner: "gin-gonic", Repo: "gin"},
		},
		{
			name: "git suffix",
			raw:  "https://github.com/gin-gonic/gin.git",
			want: gitHubRepoRef{Owner: "gin-gonic", Repo: "gin"},
		},
		{
			name: "tree ref",
			raw:  "https://github.com/owner/repo/tree/release/v1",
			want: gitHubRepoRef{Owner: "owner", Repo: "repo", Ref: "release/v1"},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := parseGitHubRepoURL(tt.raw)
			if err != nil {
				t.Fatalf("parseGitHubRepoURL returned error: %v", err)
			}
			if got != tt.want {
				t.Fatalf("parseGitHubRepoURL = %#v, want %#v", got, tt.want)
			}
		})
	}
}

func TestParseGitHubRepoURLRejectsNonGitHub(t *testing.T) {
	if _, err := parseGitHubRepoURL("https://example.com/owner/repo"); err == nil {
		t.Fatal("expected non-GitHub URL to be rejected")
	}
}

func TestGitHubSourceImporterImportsDefaultBranchZipball(t *testing.T) {
	archive := makeTestZip(t)
	var metadataCalls int
	var archiveCalls int

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/repos/owner/repo":
			metadataCalls++
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"default_branch":"main"}`))
		case "/repos/owner/repo/zipball/main":
			archiveCalls++
			w.Header().Set("Content-Type", "application/zip")
			_, _ = w.Write(archive)
		default:
			http.NotFound(w, r)
		}
	}))
	defer server.Close()

	store := &fakeGitHubObjectStore{}
	projectID := uuid.New()
	importer := newGitHubSourceImporter(store, server.Client(), server.URL, int64(len(archive)+1024))

	if err := importer.ImportSource(context.Background(), projectID, "https://github.com/owner/repo"); err != nil {
		t.Fatalf("ImportSource returned error: %v", err)
	}

	if metadataCalls != 1 {
		t.Fatalf("metadata calls = %d, want 1", metadataCalls)
	}
	if archiveCalls != 1 {
		t.Fatalf("archive calls = %d, want 1", archiveCalls)
	}
	wantKey := s3client.GenerateProjectSourcePath(projectID.String())
	if store.key != wantKey {
		t.Fatalf("object key = %q, want %q", store.key, wantKey)
	}
	if store.contentType != "application/zip" {
		t.Fatalf("content type = %q, want application/zip", store.contentType)
	}
	if !bytes.Equal(store.data, archive) {
		t.Fatal("uploaded data did not match downloaded archive")
	}
}

func makeTestZip(t *testing.T) []byte {
	t.Helper()

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	file, err := zw.Create("repo-main/README.md")
	if err != nil {
		t.Fatalf("create zip entry: %v", err)
	}
	if _, err := file.Write([]byte("hello")); err != nil {
		t.Fatalf("write zip entry: %v", err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("close zip: %v", err)
	}
	return buf.Bytes()
}
