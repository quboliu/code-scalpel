// Package integration contains integration tests that require running infrastructure.
//
// Run with: go test -v ./tests/integration/ -timeout 5m
//
// Prerequisites:
//   - API server running at localhost:8080
//   - PostgreSQL, Neo4j, MinIO available
//
// Environment variables:
//   - TEST_API_BASE: API base URL (default: http://localhost:8080/api/v1)
package integration

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/tests/testutil"
)

// sharedToken caches the auth token to avoid triggering rate limits
// when multiple tests need to log in quickly.
var (
	sharedToken     string
	sharedTokenOnce sync.Once
	sharedTokenErr  error
)

// postAuth waits for the public auth bucket to refill when the suite shares one client IP.
func postAuth(c *testutil.Client, path string, body map[string]string) *http.Response {
	const refillInterval = 2 * time.Second
	for attempt := 0; ; attempt++ {
		resp := c.Post(path, body, 0)
		if resp.StatusCode != http.StatusTooManyRequests || attempt == 3 {
			return resp
		}
		resp.Body.Close()
		time.Sleep(refillInterval)
	}
}

func getSharedToken(t *testing.T) string {
	t.Helper()
	sharedTokenOnce.Do(func() {
		base := testutil.APIBase()
		c := &testutil.Client{
			Base: base,
			HTTP: &http.Client{Timeout: 30 * time.Second},
			T:    t,
		}
		resp := postAuth(c, "/auth/login", map[string]string{
			"email":    testutil.DefaultEmail,
			"password": testutil.DefaultPassword,
		})
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			sharedTokenErr = fmt.Errorf("login failed: status=%d", resp.StatusCode)
			return
		}
		var result struct {
			Token string `json:"token"`
		}
		json.NewDecoder(resp.Body).Decode(&result)
		sharedToken = result.Token
	})
	if sharedTokenErr != nil {
		t.Fatalf("shared token error: %v", sharedTokenErr)
	}
	if sharedToken == "" {
		t.Fatal("shared token not available")
	}
	return sharedToken
}

func skipIfNoIntegration(t *testing.T) {
	t.Helper()
	if os.Getenv("TEST_INTEGRATION") == "" {
		t.Skip("Skipping integration test (set TEST_INTEGRATION=1 to run)")
	}
}

// ============================================================================
// Auth API Tests
// ============================================================================

func TestAuthLogin(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)

	t.Run("valid credentials", func(t *testing.T) {
		// Reuse the shared token to verify login works, avoiding extra rate-limited requests.
		token := getSharedToken(t)
		if token == "" {
			t.Fatal("token is empty")
		}
	})

	t.Run("invalid credentials", func(t *testing.T) {
		resp := postAuth(c, "/auth/login", map[string]string{
			"email":    "wrong@example.com",
			"password": "wrong",
		})
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusUnauthorized {
			t.Fatalf("invalid credentials: got %d, want 401", resp.StatusCode)
		}
	})

	t.Run("missing fields", func(t *testing.T) {
		resp := postAuth(c, "/auth/login", map[string]string{})
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("missing login fields: got %d, want 400", resp.StatusCode)
		}
	})
}

func TestAuthRegister(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)

	t.Run("register new user", func(t *testing.T) {
		email := fmt.Sprintf("test-%d@example.com", os.Getpid())
		resp := postAuth(c, "/auth/register", map[string]string{
			"email":        email,
			"password":     "TestPass123!",
			"display_name": "Test User",
		})
		defer resp.Body.Close()
		// Accept both 201 (created) and 409 (conflict if user already exists)
		if resp.StatusCode != http.StatusCreated && resp.StatusCode != http.StatusConflict {
			t.Fatalf("unexpected status: %d", resp.StatusCode)
		}
	})

	t.Run("duplicate email rejected", func(t *testing.T) {
		resp := postAuth(c, "/auth/register", map[string]string{
			"email":        testutil.DefaultEmail,
			"password":     "TestPass123!",
			"display_name": "Duplicate",
		})
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusConflict {
			t.Fatalf("duplicate email: got %d, want 409", resp.StatusCode)
		}
	})
}

// ============================================================================
// Health & Readiness Tests
// ============================================================================

func TestHealthEndpoint(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)

	// Health endpoint is at root, not under /api/v1
	resp, err := c.HTTP.Get(c.Base[:len(c.Base)-len("/api/v1")] + "/health")
	if err != nil {
		t.Fatalf("health check failed: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("health: expected 200, got %d", resp.StatusCode)
	}

	var result struct {
		Status string `json:"status"`
	}
	c.DecodeJSON(resp, &result)
	if result.Status != "healthy" {
		t.Errorf("health status: got %q, want %q", result.Status, "healthy")
	}
}

func TestReadinessEndpoint(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)

	resp, err := c.HTTP.Get(c.Base[:len(c.Base)-len("/api/v1")] + "/ready")
	if err != nil {
		t.Fatalf("readiness check failed: %v", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		t.Fatalf("ready: expected 200, got %d", resp.StatusCode)
	}

	var result struct {
		Status   string `json:"status"`
		Database string `json:"database"`
		Neo4j    string `json:"neo4j"`
	}
	c.DecodeJSON(resp, &result)
	if result.Status != "ready" {
		t.Errorf("readiness status: got %q, want %q", result.Status, "ready")
	}
}

// ============================================================================
// Projects API Tests
// ============================================================================

func TestProjectsCRUD(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)
	c.Token = getSharedToken(t)

	var projectID string

	t.Run("Create", func(t *testing.T) {
		resp := c.Post("/projects", map[string]string{
			"name":        "integration-test-project",
			"description": "Created by integration test",
			"visibility":  "private",
			"source_type": "zip_upload",
			"language":    "go",
		}, http.StatusCreated)

		var result struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		}
		c.DecodeJSON(resp, &result)
		if result.ID == "" {
			t.Fatal("project ID is empty")
		}
		projectID = result.ID
		t.Logf("created project: %s", projectID)
	})

	t.Run("Get", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s", projectID))
		c.RequireStatus(resp, http.StatusOK)

		var result struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		}
		c.DecodeJSON(resp, &result)
		if result.ID != projectID {
			t.Errorf("project ID: got %q, want %q", result.ID, projectID)
		}
		if result.Name != "integration-test-project" {
			t.Errorf("name: got %q, want %q", result.Name, "integration-test-project")
		}
	})

	t.Run("List", func(t *testing.T) {
		resp := c.Get("/projects")
		c.RequireStatus(resp, http.StatusOK)

		var result struct {
			Projects []struct {
				ID string `json:"id"`
			} `json:"projects"`
			Total int64 `json:"total"`
		}
		c.DecodeJSON(resp, &result)
		if result.Total == 0 {
			t.Fatal("expected at least 1 project")
		}
	})

	t.Run("CreateMissingFields", func(t *testing.T) {
		resp := c.Post("/projects", map[string]string{
			"name": "missing-fields",
		}, 0)
		resp.Body.Close()
		if resp.StatusCode == http.StatusCreated {
			t.Fatal("expected error for missing required fields")
		}
	})

	t.Run("Delete", func(t *testing.T) {
		resp := c.Delete(fmt.Sprintf("/projects/%s", projectID))
		resp.Body.Close()
		// Accept 200 or 204
		if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusNoContent {
			t.Fatalf("delete: expected 200/204, got %d", resp.StatusCode)
		}
	})

	t.Run("GetDeleted", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s", projectID))
		resp.Body.Close()
		if resp.StatusCode == http.StatusOK {
			t.Fatal("expected error for deleted project")
		}
	})
}

// ============================================================================
// Upload API Tests
// ============================================================================

func TestUploadFlow(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)
	c.Token = getSharedToken(t)

	// Create project first
	resp := c.Post("/projects", map[string]string{
		"name":        "upload-test",
		"description": "Upload flow test",
		"visibility":  "private",
		"source_type": "zip_upload",
		"language":    "go",
	}, http.StatusCreated)
	var project struct {
		ID string `json:"id"`
	}
	c.DecodeJSON(resp, &project)
	projectID := project.ID

	t.Cleanup(func() {
		r := c.Delete(fmt.Sprintf("/projects/%s", projectID))
		r.Body.Close()
	})

	t.Run("GetUploadURL", func(t *testing.T) {
		resp := c.Post(fmt.Sprintf("/projects/%s/upload-url", projectID), map[string]string{
			"filename": "test.zip",
		}, http.StatusOK)

		var result struct {
			UploadURL string `json:"upload_url"`
			ObjectKey string `json:"object_key"`
			ExpiresIn int    `json:"expires_in"`
		}
		c.DecodeJSON(resp, &result)
		if result.UploadURL == "" {
			t.Fatal("upload URL is empty")
		}
		if result.ObjectKey == "" {
			t.Fatal("object key is empty")
		}
		if result.ExpiresIn <= 0 {
			t.Errorf("expires_in: got %d, want > 0", result.ExpiresIn)
		}
	})

	t.Run("ConfirmWithoutUpload", func(t *testing.T) {
		resp := c.Post(fmt.Sprintf("/projects/%s/upload-complete", projectID), map[string]string{
			"object_key": "nonexistent/key.zip",
		}, 0)
		resp.Body.Close()
		// Should fail or succeed depending on implementation
		t.Logf("confirm without upload: status=%d", resp.StatusCode)
	})
}

// ============================================================================
// Unauthorized Access Tests
// ============================================================================

func TestUnauthorizedAccess(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)
	// Do NOT login — no token

	endpoints := []struct {
		method string
		path   string
	}{
		{"GET", "/projects"},
		{"POST", "/projects"},
		{"GET", "/projects/nonexistent"},
	}

	for _, ep := range endpoints {
		t.Run(fmt.Sprintf("%s_%s", ep.method, ep.path), func(t *testing.T) {
			resp := c.Request(ep.method, ep.path, nil, "")
			resp.Body.Close()
			if resp.StatusCode == http.StatusOK || resp.StatusCode == http.StatusCreated {
				t.Fatalf("expected auth error for %s %s, got %d", ep.method, ep.path, resp.StatusCode)
			}
		})
	}
}

// ============================================================================
// Graph & Files API Tests (requires existing analyzed project)
// ============================================================================

func TestGraphAPI(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)
	c.Token = getSharedToken(t)

	projectID := os.Getenv("TEST_PROJECT_ID")
	if projectID == "" {
		t.Skip("Skipping: set TEST_PROJECT_ID to an analyzed project ID")
	}

	t.Run("GetGraph", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s/graph", projectID))
		c.RequireStatus(resp, http.StatusOK)

		var graph struct {
			Nodes []any `json:"nodes"`
			Edges []any `json:"edges"`
		}
		c.DecodeJSON(resp, &graph)
		t.Logf("graph: %d nodes, %d edges", len(graph.Nodes), len(graph.Edges))
	})

	t.Run("GetFileTree", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s/files/tree", projectID))
		c.RequireStatus(resp, http.StatusOK)

		var tree map[string]any
		c.DecodeJSON(resp, &tree)
		if _, ok := tree["root"]; !ok {
			t.Fatal("file tree has no root")
		}
	})
}

// ============================================================================
// Agent API Tests
// ============================================================================

func TestAgentSessions(t *testing.T) {
	skipIfNoIntegration(t)
	c := testutil.NewClient(t)
	c.Token = getSharedToken(t)

	projectID := os.Getenv("TEST_PROJECT_ID")
	if projectID == "" {
		t.Skip("Skipping: set TEST_PROJECT_ID to an analyzed project ID")
	}

	t.Run("ListSessions", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s/agent/sessions", projectID))
		// Agent routes may not be registered if no LLM credentials
		if resp.StatusCode == http.StatusNotFound {
			t.Skip("Agent routes not registered (missing LLM credentials?)")
		}
		c.RequireStatus(resp, http.StatusOK)

		var result struct {
			Sessions []any `json:"sessions"`
		}
		c.DecodeJSON(resp, &result)
		t.Logf("agent sessions: %d", len(result.Sessions))
	})
}
