package files

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/base64"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestGetContentDecompilesClassWithSidecar(t *testing.T) {
	classBytes := []byte{0xca, 0xfe, 0xba, 0xbe, 0x00, 0x01}
	javaSource := "public class Foo {\n    public void bar() {}\n}"
	var calls int

	setMockDecompiler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.Method != http.MethodPost {
			t.Fatalf("method = %s, want POST", r.Method)
		}
		if r.URL.Path != "/decompile" {
			t.Fatalf("path = %s, want /decompile", r.URL.Path)
		}
		body, err := io.ReadAll(r.Body)
		if err != nil {
			t.Fatalf("read request body: %v", err)
		}
		if !bytes.Equal(body, classBytes) {
			t.Fatalf("body = %v, want %v", body, classBytes)
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte(javaSource))
	}))
	t.Setenv("DECOMPILER_URL", "http://decompiler.test")

	svc, projectID, userID := newFilesContentTestService(t, classBytes)
	resp, err := svc.GetContent(context.Background(), projectID, userID, "com/example/Foo.class")
	if err != nil {
		t.Fatalf("GetContent returned error: %v", err)
	}

	if resp.Content != javaSource {
		t.Fatalf("content = %q, want %q", resp.Content, javaSource)
	}
	if resp.Extension != ".java" {
		t.Fatalf("extension = %q, want .java", resp.Extension)
	}
	if resp.IsBinary {
		t.Fatalf("is_binary = true, want false")
	}
	if !resp.Decompiled {
		t.Fatalf("decompiled = false, want true")
	}
	if resp.Encoding != "utf-8" {
		t.Fatalf("encoding = %q, want utf-8", resp.Encoding)
	}
	if resp.LineCount != 3 {
		t.Fatalf("line_count = %d, want 3", resp.LineCount)
	}
	if calls != 1 {
		t.Fatalf("sidecar calls = %d, want 1", calls)
	}
}

func TestGetContentFallsBackToBinaryWhenSidecarFails(t *testing.T) {
	classBytes := []byte{0xca, 0xfe, 0xba, 0xbe, 0x00, 0x01}
	setMockDecompiler(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "decompile failed", http.StatusInternalServerError)
	}))
	t.Setenv("DECOMPILER_URL", "http://decompiler.test")

	svc, projectID, userID := newFilesContentTestService(t, classBytes)
	resp, err := svc.GetContent(context.Background(), projectID, userID, "com/example/Foo.class")
	if err != nil {
		t.Fatalf("GetContent returned error: %v", err)
	}

	wantContent := base64.StdEncoding.EncodeToString(classBytes)
	if resp.Content != wantContent {
		t.Fatalf("content = %q, want fallback base64 %q", resp.Content, wantContent)
	}
	if resp.Extension != ".class" {
		t.Fatalf("extension = %q, want .class", resp.Extension)
	}
	if !resp.IsBinary {
		t.Fatalf("is_binary = false, want true")
	}
	if resp.Decompiled {
		t.Fatalf("decompiled = true, want false")
	}
	if resp.Encoding != "base64" {
		t.Fatalf("encoding = %q, want base64", resp.Encoding)
	}
}

func TestGetContentAllowsGitURLSourceArchive(t *testing.T) {
	classBytes := []byte("package com.example; class Foo {}")
	svc, projectID, userID := newFilesContentTestServiceWithSourceType(t, classBytes, models.SourceTypeGitURL)

	resp, err := svc.GetContent(context.Background(), projectID, userID, "README.md")
	if err != nil {
		t.Fatalf("GetContent returned error: %v", err)
	}
	if resp.Path != "README.md" {
		t.Fatalf("path = %q, want README.md", resp.Path)
	}
	if resp.Content != "# fixture\n" {
		t.Fatalf("content = %q, want fixture", resp.Content)
	}
}

func newFilesContentTestService(t *testing.T, classBytes []byte) (*Service, uuid.UUID, uuid.UUID) {
	return newFilesContentTestServiceWithSourceType(t, classBytes, models.SourceTypeZipUpload)
}

func newFilesContentTestServiceWithSourceType(t *testing.T, classBytes []byte, sourceType models.SourceType) (*Service, uuid.UUID, uuid.UUID) {
	t.Helper()

	db := newFilesContentTestDB(t)
	projectID := uuid.New()
	userID := uuid.New()
	project := models.Project{
		ID:         projectID,
		OwnerID:    userID,
		Name:       "class preview",
		Visibility: models.VisibilityPrivate,
		SourceType: sourceType,
		Language:   "java",
		CreatedAt:  time.Now(),
		UpdatedAt:  time.Now(),
	}
	if err := db.Create(&project).Error; err != nil {
		t.Fatalf("create project: %v", err)
	}

	zipPath := writeFilesContentTestZip(t, classBytes)
	reader, err := zip.OpenReader(zipPath)
	if err != nil {
		t.Fatalf("open test zip: %v", err)
	}
	index := buildZipIndex(reader.File)
	root, fileCount, dirCount := buildTree(index)
	if err := reader.Close(); err != nil {
		t.Fatalf("close test zip: %v", err)
	}

	svc := NewService(NewGormRepository(db), nil)
	svc.projectCache[projectID] = &projectArchiveCache{
		zipPath:      zipPath,
		tempDir:      filepath.Dir(zipPath),
		index:        index,
		treeResponse: FileTreeResponse{Root: root, TotalFiles: fileCount, TotalDirs: dirCount},
		contentCache: make(map[string]FileContentResponse),
		expiresAt:    time.Now().Add(time.Hour),
	}
	return svc, projectID, userID
}

func newFilesContentTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.Exec(`CREATE TABLE projects (
		id uuid PRIMARY KEY,
		owner_id uuid NOT NULL,
		name text NOT NULL,
		description text,
		visibility text NOT NULL,
		source_type text NOT NULL,
		source_url text,
		language text,
		latest_successful_run_id uuid,
		latest_successful_completed_at datetime,
		created_at datetime,
		updated_at datetime,
		deleted_at datetime
	)`).Error; err != nil {
		t.Fatalf("create projects table: %v", err)
	}
	return db
}

func writeFilesContentTestZip(t *testing.T, classBytes []byte) string {
	t.Helper()
	tempDir := t.TempDir()
	zipPath := filepath.Join(tempDir, "source.zip")
	file, err := os.Create(zipPath)
	if err != nil {
		t.Fatalf("create test zip: %v", err)
	}
	zw := zip.NewWriter(file)

	classEntry, err := zw.Create("com/example/Foo.class")
	if err != nil {
		t.Fatalf("create class entry: %v", err)
	}
	if _, err := classEntry.Write(classBytes); err != nil {
		t.Fatalf("write class entry: %v", err)
	}

	readmeEntry, err := zw.Create("README.md")
	if err != nil {
		t.Fatalf("create readme entry: %v", err)
	}
	if _, err := readmeEntry.Write([]byte("# fixture\n")); err != nil {
		t.Fatalf("write readme entry: %v", err)
	}

	if err := zw.Close(); err != nil {
		t.Fatalf("close zip writer: %v", err)
	}
	if err := file.Close(); err != nil {
		t.Fatalf("close zip file: %v", err)
	}
	return zipPath
}

func setMockDecompiler(t *testing.T, handler http.Handler) {
	t.Helper()
	previous := decompilerHTTPClient
	decompilerHTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, req)
		return recorder.Result(), nil
	})}
	t.Cleanup(func() {
		decompilerHTTPClient = previous
	})
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}
