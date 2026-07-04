// Package testutil provides shared test helpers for integration and E2E tests.
package testutil

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// DefaultAPIBase is the default API base URL for tests.
const DefaultAPIBase = "http://localhost:8080/api/v1"

// DefaultEmail is the default admin email.
const DefaultEmail = "admin@codescalpel.local"

// DefaultPassword is the default admin password.
const DefaultPassword = "Admin123456!"

// DefaultSeedAssetsRoot is the canonical external seed asset root used by dev compose.
const DefaultSeedAssetsRoot = "/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets"

// APIBase returns the API base URL, preferring the TEST_API_BASE env var.
func APIBase() string {
	if v := os.Getenv("TEST_API_BASE"); v != "" {
		return v
	}
	return DefaultAPIBase
}

// SampleZIPPath returns a source zip for E2E upload tests. It prefers an
// explicit TEST_SAMPLE_ZIP, otherwise it packs an external seed codeset
// directory into a temporary zip so tests do not depend on repo-local seed zips.
func SampleZIPPath(t *testing.T) string {
	t.Helper()
	if v := os.Getenv("TEST_SAMPLE_ZIP"); v != "" {
		return v
	}
	sourceDir := os.Getenv("TEST_SAMPLE_CODESET_DIR")
	if sourceDir == "" {
		sourceDir = filepath.Join(DefaultSeedAssetsRoot, "codesets", "pd")
	}
	if info, err := os.Stat(sourceDir); err != nil || !info.IsDir() {
		t.Skipf("sample codeset dir not found at %s; set TEST_SAMPLE_CODESET_DIR or TEST_SAMPLE_ZIP", sourceDir)
	}
	zipPath := filepath.Join(t.TempDir(), "sample-codeset.zip")
	if err := zipDirectoryForTest(sourceDir, zipPath); err != nil {
		t.Fatalf("pack sample codeset %s: %v", sourceDir, err)
	}
	return zipPath
}

func zipDirectoryForTest(root, dest string) error {
	out, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer out.Close()

	zw := zip.NewWriter(out)
	defer zw.Close()

	root = filepath.Clean(root)
	return filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if path == root {
			return nil
		}
		name := entry.Name()
		if entry.IsDir() {
			if shouldSkipSampleZipDir(name) {
				return filepath.SkipDir
			}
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
		header := &zip.FileHeader{Name: filepath.ToSlash(rel), Method: zip.Deflate}
		header.SetMode(info.Mode().Perm())
		writer, err := zw.CreateHeader(header)
		if err != nil {
			return err
		}
		in, err := os.Open(path)
		if err != nil {
			return err
		}
		defer in.Close()
		_, err = io.Copy(writer, in)
		return err
	})
}

func shouldSkipSampleZipDir(name string) bool {
	switch strings.ToLower(name) {
	case ".git", ".hg", ".svn", "node_modules", ".next", "dist", "build", "target", ".cache", "coverage":
		return true
	default:
		return false
	}
}

// Client wraps an http.Client with a JWT token and base URL.
type Client struct {
	Base  string
	Token string
	HTTP  *http.Client
	T     *testing.T
}

// NewClient creates a test client.
//
// fail-closed（03-design.md 全局原则）：
//   - 先过 RequireTestStack 护栏——必须显式指向一次性测试栈，绝不静默连开发/生产主栈；
//   - API 不可达时 t.Fatal 而非 t.Skip——被显式启用却连不上是真实失败，不许假绿。
//
// 历史行为（默认连 localhost:8080 主栈 + 不可达就 Skip）已废除：那会让 e2e 跑飞污染主库。
func NewClient(t *testing.T) *Client {
	t.Helper()
	RequireTestStack(t)
	base := APIBase()
	c := &Client{
		Base: base,
		HTTP: &http.Client{Timeout: 30 * time.Second},
		T:    t,
	}
	// Check API reachability (fail-closed)
	resp, err := c.HTTP.Get(base[:len(base)-len("/api/v1")] + "/health")
	if err != nil {
		t.Fatalf("API unreachable at %s (fail-closed; is the isolated full stack up?): %v", base, err)
	}
	resp.Body.Close()
	return c
}

// Login authenticates and stores the token. Fails the test on error.
func (c *Client) Login(email, password string) {
	c.T.Helper()
	body := map[string]string{"email": email, "password": password}
	resp := c.Post("/auth/login", body, 0)
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		data, _ := io.ReadAll(resp.Body)
		c.T.Fatalf("login failed: status=%d body=%s", resp.StatusCode, data)
	}

	var result struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		c.T.Fatalf("login response decode: %v", err)
	}
	c.Token = result.Token
}

// LoginDefault logs in with the default admin credentials.
func (c *Client) LoginDefault() {
	c.T.Helper()
	c.Login(DefaultEmail, DefaultPassword)
}

// Request sends an HTTP request and returns the response. Fails on transport error.
func (c *Client) Request(method, path string, body io.Reader, contentType string) *http.Response {
	c.T.Helper()
	url := c.Base + path
	req, err := http.NewRequest(method, url, body)
	if err != nil {
		c.T.Fatalf("create request: %v", err)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
	}
	resp, err := c.HTTP.Do(req)
	if err != nil {
		c.T.Fatalf("request %s %s: %v", method, path, err)
	}
	return resp
}

// Get sends a GET request.
func (c *Client) Get(path string) *http.Response {
	return c.Request("GET", path, nil, "")
}

// Post sends a POST request with JSON body. expectedStatus=0 skips status check.
func (c *Client) Post(path string, body any, expectedStatus int) *http.Response {
	c.T.Helper()
	data, err := json.Marshal(body)
	if err != nil {
		c.T.Fatalf("marshal body: %v", err)
	}
	resp := c.Request("POST", path, bytes.NewReader(data), "application/json")
	if expectedStatus != 0 && resp.StatusCode != expectedStatus {
		respBody, _ := io.ReadAll(resp.Body)
		c.T.Fatalf("POST %s: expected %d, got %d: %s", path, expectedStatus, resp.StatusCode, respBody)
	}
	return resp
}

// Put sends a PUT request with JSON body. expectedStatus=0 skips status check.
func (c *Client) Put(path string, body any, expectedStatus int) *http.Response {
	c.T.Helper()
	data, err := json.Marshal(body)
	if err != nil {
		c.T.Fatalf("marshal body: %v", err)
	}
	resp := c.Request("PUT", path, bytes.NewReader(data), "application/json")
	if expectedStatus != 0 && resp.StatusCode != expectedStatus {
		respBody, _ := io.ReadAll(resp.Body)
		c.T.Fatalf("PUT %s: expected %d, got %d: %s", path, expectedStatus, resp.StatusCode, respBody)
	}
	return resp
}

// Delete sends a DELETE request.
func (c *Client) Delete(path string) *http.Response {
	return c.Request("DELETE", path, nil, "")
}

// PutFile uploads a file via PUT to the given full URL (not relative path).
func (c *Client) PutFile(fullURL, filePath string) *http.Response {
	c.T.Helper()
	f, err := os.Open(filePath)
	if err != nil {
		c.T.Fatalf("open file %s: %v", filePath, err)
	}
	defer f.Close()

	fi, err := f.Stat()
	if err != nil {
		c.T.Fatalf("stat file %s: %v", filePath, err)
	}

	req, err := http.NewRequest("PUT", fullURL, f)
	if err != nil {
		c.T.Fatalf("create PUT request: %v", err)
	}
	req.Header.Set("Content-Type", "application/zip")
	req.ContentLength = fi.Size()
	resp, err := c.HTTP.Do(req)
	if err != nil {
		c.T.Fatalf("PUT file: %v", err)
	}
	return resp
}

// DecodeJSON decodes the response body into dst. Fails on error.
func (c *Client) DecodeJSON(resp *http.Response, dst any) {
	c.T.Helper()
	defer resp.Body.Close()
	if err := json.NewDecoder(resp.Body).Decode(dst); err != nil {
		c.T.Fatalf("decode JSON: %v", err)
	}
}

// RequireStatus checks the response status code and fails the test with body on mismatch.
func (c *Client) RequireStatus(resp *http.Response, expected int) {
	c.T.Helper()
	if resp.StatusCode != expected {
		body, _ := io.ReadAll(resp.Body)
		c.T.Fatalf("expected status %d, got %d: %s", expected, resp.StatusCode, body)
	}
}

// WaitForJob polls a job status until it reaches a terminal state or times out.
// Returns the final status.
func (c *Client) WaitForJob(projectID, jobID string, timeout time.Duration) string {
	c.T.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		resp := c.Get(fmt.Sprintf("/projects/%s/jobs", projectID))
		var result struct {
			Jobs []struct {
				ID     string `json:"id"`
				Status string `json:"status"`
			} `json:"jobs"`
		}
		c.DecodeJSON(resp, &result)

		for _, j := range result.Jobs {
			if j.ID == jobID {
				if j.Status == "success" || j.Status == "failed" || j.Status == "error" {
					return j.Status
				}
			}
		}
		time.Sleep(3 * time.Second)
	}
	c.T.Fatalf("job %s did not complete within %v", jobID, timeout)
	return ""
}
