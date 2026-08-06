// Package e2e contains end-to-end tests that require a fully deployed system.
//
// Run with: go test -tags=e2e -v ./tests/e2e/ -timeout 10m
//
// Prerequisites:
//   - All services running via docker compose
//   - external seed assets available at /home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets
//
// Environment variables:
//   - TEST_API_BASE: API base URL (default: http://localhost:8080/api/v1)
//   - TEST_SAMPLE_ZIP: optional prebuilt sample ZIP
//   - TEST_SAMPLE_CODESET_DIR: optional source directory to zip for upload
package e2e

import (
	"fmt"
	"net/http"
	"os"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/tests/testutil"
)

// TestFullFlowGinZIP tests the complete flow:
// login → create project → upload ZIP → analyze → verify graph → verify files → cleanup
func TestFullFlowGinZIP(t *testing.T) {
	if os.Getenv("TEST_E2E") == "" {
		t.Skip("Skipping E2E test (set TEST_E2E=1 to run)")
	}

	c := testutil.NewClient(t)
	c.LoginDefault()

	var projectID string

	// Cleanup: delete project at the end
	t.Cleanup(func() {
		if projectID != "" {
			resp := c.Delete(fmt.Sprintf("/projects/%s", projectID))
			resp.Body.Close()
			t.Logf("cleanup: deleted project %s", projectID)
		}
	})

	// Step 1: Create project
	t.Run("CreateProject", func(t *testing.T) {
		resp := c.Post("/projects", map[string]string{
			"name":        "e2e-gin-test",
			"description": "E2E test project for gin framework",
			"visibility":  "private",
			"source_type": "zip_upload",
			"language":    "go",
		}, http.StatusCreated)

		var project struct {
			ID string `json:"id"`
		}
		c.DecodeJSON(resp, &project)
		if project.ID == "" {
			t.Fatal("project ID is empty")
		}
		projectID = project.ID
		t.Logf("created project: %s", projectID)
	})

	// Step 2: Get upload URL
	var uploadURL, objectKey string
	t.Run("GetUploadURL", func(t *testing.T) {
		resp := c.Post(fmt.Sprintf("/projects/%s/upload-url", projectID), map[string]string{
			"filename": "gin-v1.10.0.zip",
		}, http.StatusOK)

		var result struct {
			UploadURL string `json:"upload_url"`
			ObjectKey string `json:"object_key"`
		}
		c.DecodeJSON(resp, &result)
		if result.UploadURL == "" {
			t.Fatal("upload URL is empty")
		}
		uploadURL = result.UploadURL
		objectKey = result.ObjectKey
		t.Logf("got upload URL, object_key: %s", objectKey)
	})

	// Step 3: Upload ZIP to MinIO
	var uploadOK bool
	t.Run("UploadZIP", func(t *testing.T) {
		zipPath := testutil.SampleZIPPath(t)
		if _, err := os.Stat(zipPath); os.IsNotExist(err) {
			t.Skipf("sample ZIP not found at %s", zipPath)
		}
		resp := c.PutFile(uploadURL, zipPath)
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("upload failed: status=%d", resp.StatusCode)
		}
		uploadOK = true
		t.Log("ZIP uploaded successfully")
	})

	// Step 4: Confirm upload
	t.Run("ConfirmUpload", func(t *testing.T) {
		if !uploadOK {
			t.Skip("upload did not succeed")
		}
		resp := c.Post(fmt.Sprintf("/projects/%s/upload-complete", projectID), map[string]string{
			"object_key": objectKey,
		}, http.StatusOK)

		var result struct {
			Success bool `json:"success"`
		}
		c.DecodeJSON(resp, &result)
		if !result.Success {
			t.Fatal("upload confirmation failed")
		}
		t.Log("upload confirmed")
	})

	// Step 5: Trigger analysis
	var jobID string
	t.Run("TriggerAnalysis", func(t *testing.T) {
		resp := c.Post(fmt.Sprintf("/projects/%s/analyze", projectID), map[string]string{
			"language": "go",
		}, http.StatusCreated)

		var result struct {
			ID     string `json:"id"`
			Status string `json:"status"`
		}
		c.DecodeJSON(resp, &result)
		if result.ID == "" {
			t.Fatal("job ID is empty")
		}
		jobID = result.ID
		t.Logf("analysis started: job=%s status=%s", jobID, result.Status)
	})

	// Step 6: Wait for analysis to complete
	t.Run("WaitForAnalysis", func(t *testing.T) {
		status := c.WaitForJob(projectID, jobID, 5*time.Minute)
		if status != "success" {
			t.Fatalf("analysis failed: status=%s", status)
		}
		t.Log("analysis completed successfully")
	})

	// Step 7: Verify knowledge graph
	t.Run("VerifyGraph", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s/graph", projectID))
		c.RequireStatus(resp, http.StatusOK)

		var graph struct {
			Nodes []struct {
				Type string `json:"type"`
			} `json:"nodes"`
			Edges []struct {
				Type string `json:"type"`
			} `json:"edges"`
		}
		c.DecodeJSON(resp, &graph)

		if len(graph.Nodes) == 0 {
			t.Fatal("graph has no nodes")
		}
		if len(graph.Edges) == 0 {
			t.Fatal("graph has no edges")
		}

		// Count node types
		nodeTypes := map[string]int{}
		for _, n := range graph.Nodes {
			nodeTypes[n.Type]++
		}
		edgeTypes := map[string]int{}
		for _, e := range graph.Edges {
			edgeTypes[e.Type]++
		}

		t.Logf("graph: %d nodes %v, %d edges %v", len(graph.Nodes), nodeTypes, len(graph.Edges), edgeTypes)

		// Gin framework should have these node types
		for _, required := range []string{"Package", "Function", "Struct"} {
			if nodeTypes[required] == 0 {
				t.Errorf("expected %s nodes, got 0", required)
			}
		}

		// Should have CALLS and DEFINES edges at minimum
		for _, required := range []string{"CALLS", "DEFINES"} {
			if edgeTypes[required] == 0 {
				t.Errorf("expected %s edges, got 0", required)
			}
		}
	})

	// Step 8: Verify file tree
	t.Run("VerifyFileTree", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s/files/tree", projectID))
		c.RequireStatus(resp, http.StatusOK)

		var tree map[string]any
		c.DecodeJSON(resp, &tree)

		root, ok := tree["root"]
		if !ok {
			t.Fatal("file tree has no root")
		}
		rootMap, ok := root.(map[string]any)
		if !ok {
			t.Fatal("root is not a map")
		}
		children, ok := rootMap["children"].([]any)
		if !ok || len(children) == 0 {
			t.Fatal("file tree root has no children")
		}
		t.Logf("file tree: root has %d children", len(children))
	})

	// Step 9: Verify file content (read a known file from gin)
	t.Run("VerifyFileContent", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s/files/content?path=gin.go", projectID))
		c.RequireStatus(resp, http.StatusOK)

		var content struct {
			Content string `json:"content"`
			Path    string `json:"path"`
		}
		c.DecodeJSON(resp, &content)
		if content.Content == "" {
			t.Fatal("file content is empty")
		}
		if len(content.Content) < 100 {
			t.Errorf("file content too short: %d bytes", len(content.Content))
		}
		t.Logf("file content: %d bytes", len(content.Content))
	})

	// Step 10: Verify project list includes our project
	t.Run("VerifyProjectList", func(t *testing.T) {
		resp := c.Get("/projects")
		c.RequireStatus(resp, http.StatusOK)

		var result struct {
			Projects []struct {
				ID   string `json:"id"`
				Name string `json:"name"`
			} `json:"projects"`
		}
		c.DecodeJSON(resp, &result)

		found := false
		for _, p := range result.Projects {
			if p.ID == projectID {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("project %s not found in project list", projectID)
		}
	})

	// Step 11: Verify job list
	t.Run("VerifyJobList", func(t *testing.T) {
		resp := c.Get(fmt.Sprintf("/projects/%s/jobs", projectID))
		c.RequireStatus(resp, http.StatusOK)

		var result struct {
			Jobs []struct {
				ID       string `json:"id"`
				Status   string `json:"status"`
				Language string `json:"language"`
				Progress int    `json:"progress"`
			} `json:"jobs"`
		}
		c.DecodeJSON(resp, &result)

		if len(result.Jobs) == 0 {
			t.Fatal("no jobs found")
		}

		found := false
		for _, j := range result.Jobs {
			if j.ID == jobID {
				found = true
				if j.Status != "success" {
					t.Errorf("job status: got %s, want success", j.Status)
				}
				if j.Progress != 100 {
					t.Errorf("job progress: got %d, want 100", j.Progress)
				}
			}
		}
		if !found {
			t.Errorf("job %s not found", jobID)
		}
	})
}
