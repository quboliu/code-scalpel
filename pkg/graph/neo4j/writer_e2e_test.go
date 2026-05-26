//go:build integration

package neo4j

import (
	"archive/zip"
	"context"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	goanalyzer "github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestWriterGinAnalyzerVocabularyE2E(t *testing.T) {
	client := newLocalNeo4jClientOrSkip(t)
	defer client.Close(context.Background())

	zipPath := findGinZipOrSkip(t)
	ginRoot := extractGinZip(t, zipPath)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	analyzer := goanalyzer.NewSSAAnalyzer()
	result, err := analyzer.Analyze(ctx, ginRoot)
	if err != nil {
		t.Fatalf("analyze gin demo: %v", err)
	}
	if len(result.GetNodes()) == 0 || len(result.GetEdges()) == 0 {
		t.Fatalf("analyze gin demo produced empty graph: nodes=%d edges=%d", len(result.GetNodes()), len(result.GetEdges()))
	}

	assertAnalysisVocabularyValid(t, result)

	projectID := "writer-gin-vocab-e2e-" + strconv.FormatInt(time.Now().UnixNano(), 10)
	defer client.ClearProject(context.Background(), projectID, nil)

	if err := client.EnsureIndexes(ctx); err != nil {
		t.Fatalf("ensure indexes: %v", err)
	}
	if err := client.WriteIR(ctx, projectID, result); err != nil {
		t.Fatalf("write gin IR: %v", err)
	}

	writtenEdges := countWrittenEdges(t, ctx, client, projectID)
	if writtenEdges != int64(len(result.GetEdges())) {
		t.Fatalf("written edge count=%d, want %d", writtenEdges, len(result.GetEdges()))
	}
	assertWrittenRelationTypesCanonical(t, ctx, client, projectID)
}

func newLocalNeo4jClientOrSkip(t *testing.T) *Client {
	t.Helper()

	cfg := config.Neo4jConfig{
		URI:      envOrDefault("NEO4J_URI", "bolt://localhost:7687"),
		Username: envOrDefault("NEO4J_USERNAME", "neo4j"),
		Password: envOrDefault("NEO4J_PASSWORD", "Admin123456!"),
		Database: envOrDefault("NEO4J_DATABASE", "neo4j"),
	}
	client, err := NewClient(cfg)
	if err != nil {
		t.Skipf("requires docker-compose neo4j; run with INTEGRATION=1: create client: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := client.Ping(ctx); err != nil {
		client.Close(context.Background())
		t.Skipf("requires docker-compose neo4j; run with INTEGRATION=1: %v", err)
	}
	return client
}

func findGinZipOrSkip(t *testing.T) string {
	t.Helper()

	candidates := []string{}
	if path := os.Getenv("TEST_GIN_ZIP"); path != "" {
		candidates = append(candidates, path)
	}
	candidates = append(candidates,
		"../../../example/gin-v1.10.0.zip",
		"../../../internal/bootstrap/assets/gin-v1.10.0.zip",
	)

	for _, candidate := range candidates {
		if _, err := os.Stat(candidate); err == nil {
			return candidate
		}
	}
	t.Skip("requires bundled gin demo zip; set TEST_GIN_ZIP or keep example/gin-v1.10.0.zip")
	return ""
}

func extractGinZip(t *testing.T, zipPath string) string {
	t.Helper()

	dest := t.TempDir()
	if err := unzipToDir(zipPath, dest); err != nil {
		t.Fatalf("extract gin zip: %v", err)
	}

	root, err := findGoModuleRoot(dest)
	if err != nil {
		t.Fatalf("find gin module root: %v", err)
	}
	return root
}

func unzipToDir(zipPath, dest string) error {
	reader, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer reader.Close()

	cleanDest := filepath.Clean(dest)
	for _, file := range reader.File {
		target := filepath.Clean(filepath.Join(dest, file.Name))
		if target != cleanDest && !strings.HasPrefix(target, cleanDest+string(os.PathSeparator)) {
			return fmt.Errorf("unsafe zip path: %s", file.Name)
		}
		if file.FileInfo().IsDir() {
			if err := os.MkdirAll(target, file.Mode()); err != nil {
				return err
			}
			continue
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		src, err := file.Open()
		if err != nil {
			return err
		}
		dst, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, file.Mode())
		if err != nil {
			src.Close()
			return err
		}
		_, copyErr := io.Copy(dst, src)
		closeErr := dst.Close()
		src.Close()
		if copyErr != nil {
			return copyErr
		}
		if closeErr != nil {
			return closeErr
		}
	}
	return nil
}

func findGoModuleRoot(root string) (string, error) {
	var moduleRoot string
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() {
			switch entry.Name() {
			case ".git", "vendor", "node_modules":
				return filepath.SkipDir
			}
			return nil
		}
		if entry.Name() == "go.mod" {
			moduleRoot = filepath.Dir(path)
			return filepath.SkipAll
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	if moduleRoot == "" {
		return "", fmt.Errorf("go.mod not found under %s", root)
	}
	return moduleRoot, nil
}

func assertAnalysisVocabularyValid(t *testing.T, result *irv1.AnalysisResult) {
	t.Helper()

	nodeIDToType := make(map[string]irv1.NodeType, len(result.GetNodes()))
	validationErrors := 0
	for _, node := range result.GetNodes() {
		nodeIDToType[node.GetId()] = node.GetType()
		if err := ValidateNodeType(node.GetType()); err != nil {
			t.Errorf("invalid node type node_id=%s type=%s: %v", node.GetId(), node.GetType(), err)
			validationErrors++
		}
	}

	if err := ValidateBatchOutDegree(result.GetEdges()); err != nil {
		t.Errorf("invalid edge batch out-degree: %v", err)
		validationErrors++
	}

	for _, edge := range result.GetEdges() {
		srcType, ok := nodeIDToType[edge.GetSourceId()]
		if !ok {
			t.Errorf("edge source node missing in analyzer output: %s", edge.GetSourceId())
			validationErrors++
			continue
		}
		dstType, ok := nodeIDToType[edge.GetTargetId()]
		if !ok {
			t.Errorf("edge target node missing in analyzer output: %s", edge.GetTargetId())
			validationErrors++
			continue
		}
		if err := ValidateEdgeWithEndpoints(edge.GetType(), srcType, dstType); err != nil {
			t.Errorf("invalid edge source=%s target=%s type=%s: %v", edge.GetSourceId(), edge.GetTargetId(), edge.GetType(), err)
			validationErrors++
		}
	}

	if validationErrors != 0 {
		t.Fatalf("gin analyzer output has %d vocabulary validation errors", validationErrors)
	}
}

func countWrittenEdges(t *testing.T, ctx context.Context, client *Client, projectID string) int64 {
	t.Helper()

	result, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			RETURN count(r) AS total
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		total, _ := record.Get("total")
		return toInt64(total), nil
	})
	if err != nil {
		t.Fatalf("count written edges: %v", err)
	}
	return result.(int64)
}

func assertWrittenRelationTypesCanonical(t *testing.T, ctx context.Context, client *Client, projectID string) {
	t.Helper()

	allowed := make(map[string]struct{}, len(validEdgeTypes))
	for edgeType := range validEdgeTypes {
		allowed[RelationName(edgeType)] = struct{}{}
	}

	result, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			RETURN DISTINCT type(r) AS relType
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		var relTypes []string
		for cursor.Next(ctx) {
			raw, _ := cursor.Record().Get("relType")
			relTypes = append(relTypes, fmt.Sprintf("%v", raw))
		}
		if err := cursor.Err(); err != nil {
			return nil, err
		}
		return relTypes, nil
	})
	if err != nil {
		t.Fatalf("read written relation types: %v", err)
	}

	for _, relType := range result.([]string) {
		if _, ok := allowed[relType]; !ok {
			t.Fatalf("written relation type %q is not canonical vocabulary", relType)
		}
	}
}

func envOrDefault(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
