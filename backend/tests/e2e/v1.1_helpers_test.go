//go:build mvp_gate
// +build mvp_gate

package e2e

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
	ir1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"github.com/quboliu/code-scalpel/backend/tests/testutil"

	neo4jdriver "github.com/neo4j/neo4j-go-driver/v5/neo4j"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type analysisRunRow struct {
	Status string `gorm:"column:graph_write_status"`
}

type fingerprintRow struct {
	FilePath   string    `gorm:"column:file_path"`
	LastSeenAt time.Time `gorm:"column:last_seen_at"`
}

type mvpGateGraphReader interface {
	ExecuteRead(ctx context.Context, work func(tx neo4jdriver.ManagedTransaction) (any, error)) (any, error)
}

func skipIfNoMvpGateInfra(t *testing.T) {
	t.Helper()
	if os.Getenv("INTEGRATION") == "" {
		t.Skip("requires docker-compose stack; INTEGRATION=1 to enable")
	}
}

func newMvpGateAPIClient(t *testing.T) *testutil.Client {
	t.Helper()
	c := testutil.NewClient(t)
	c.LoginDefault()
	return c
}

func requireMvpGateIncrementalMode(t *testing.T, incremental bool) {
	t.Helper()
	expected := "false"
	if incremental {
		expected = "true"
	}
	if raw := strings.TrimSpace(strings.ToLower(os.Getenv("CS_INCREMENTAL_ENABLED"))); raw != "" && raw != expected {
		t.Skipf("requires stack variable CS_INCREMENTAL_ENABLED=%s (got %q). set before running this test", expected, raw)
	}
}

func mustMvpGateProjectID(t *testing.T) string {
	t.Helper()
	if v := os.Getenv("MVP_GATE_GIN_PROJECT_ID"); v != "" {
		return v
	}
	if v := os.Getenv("TEST_GIN_PROJECT_ID"); v != "" {
		return v
	}
	return "d90cc154-53cc-4693-809b-94d201f26af0"
}

func mustOpenMvpGatePostgres(t *testing.T) *gorm.DB {
	t.Helper()
	dbCfg := config.DatabaseConfig{
		Host:     envOrDefault("DB_HOST", "localhost"),
		Port:     envIntOrDefault("DB_PORT", 5432),
		User:     envOrDefault("DB_USER", "postgres"),
		Password: envOrDefault("DB_PASSWORD", "postgres"),
		DBName:   envOrDefault("DB_NAME", "codescalpel"),
		SSLMode:  envOrDefault("DB_SSLMODE", "disable"),
	}

	db, err := gorm.Open(postgres.Open(dbCfg.DSN()), &gorm.Config{})
	if err != nil {
		t.Skipf("requires docker-compose postgres; INTEGRATION=1 to enable: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Skipf("requires docker-compose postgres; INTEGRATION=1 to enable: %v", err)
	}
	t.Cleanup(func() {
		_ = sqlDB.Close()
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		_ = sqlDB.Close()
		t.Skipf("requires docker-compose postgres; INTEGRATION=1 to enable: %v", err)
	}
	return db
}

func mustOpenMvpGateNeo4jClient(t *testing.T) mvpGateGraphReader {
	t.Helper()
	cfg := config.Neo4jConfig{
		URI:      envOrDefault("NEO4J_URI", "bolt://localhost:7687"),
		Username: envOrDefault("NEO4J_USERNAME", "neo4j"),
		Password: envOrDefault("NEO4J_PASSWORD", "Admin123456!"),
		Database: envOrDefault("NEO4J_DATABASE", "neo4j"),
	}
	client, err := neo4jclient.NewClient(cfg)
	if err != nil {
		t.Skipf("requires docker-compose neo4j; INTEGRATION=1 to enable: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := client.Ping(ctx); err != nil {
		client.Close(context.Background())
		t.Skipf("requires docker-compose neo4j; INTEGRATION=1 to enable: %v", err)
	}
	t.Cleanup(func() {
		_ = client.Close(context.Background())
	})
	return client
}

func envOrDefault(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func envIntOrDefault(key string, fallback int) int {
	value := strings.TrimSpace(os.Getenv(key))
	if value == "" {
		return fallback
	}
	parsed, err := strconv.Atoi(value)
	if err != nil {
		return fallback
	}
	return parsed
}

func triggerAnalysisJob(t *testing.T, c *testutil.Client, projectID string) string {
	t.Helper()
	resp := c.Post(fmt.Sprintf("/projects/%s/analyze", projectID), map[string]interface{}{
		"language": "go",
		"force":    true,
	}, http.StatusCreated)
	var result struct {
		ID string `json:"id"`
	}
	c.DecodeJSON(resp, &result)
	if result.ID == "" {
		t.Fatal("analyze response missing job id")
	}
	return result.ID
}

func waitForJobCompletion(t *testing.T, c *testutil.Client, projectID, jobID string) {
	t.Helper()
	status := c.WaitForJob(projectID, jobID, 5*time.Minute)
	if status != "success" {
		t.Fatalf("analysis job failed or timed out: status=%q", status)
	}
}

func countAnalysisRunsByJobID(db *gorm.DB, jobID string) (int64, error) {
	var count int64
	err := db.Raw(`SELECT COUNT(*) FROM analysis_runs WHERE job_id = ?`, jobID).Scan(&count).Error
	return count, err
}

func waitForLatestAnalysisRunCompleted(db *gorm.DB, jobID string, timeout time.Duration) (string, error) {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		var rows []analysisRunRow
		if err := db.Raw(`
			SELECT graph_write_status
			FROM analysis_runs
			WHERE job_id = ?
			ORDER BY started_at DESC
			LIMIT 1
		`, jobID).Scan(&rows).Error; err != nil {
			return "", err
		}
		if len(rows) > 0 {
			switch rows[0].Status {
			case "completed":
				return "completed", nil
			case "failed":
				return "failed", fmt.Errorf("analysis run failed for job %s", jobID)
			}
		}
		time.Sleep(3 * time.Second)
	}
	return "", fmt.Errorf("analysis run for job %s did not complete within %s", jobID, timeout)
}

func queryProjectFingerprintRows(db *gorm.DB, projectID string) (map[string]time.Time, error) {
	rows := []fingerprintRow{}
	if err := db.Raw(`SELECT file_path, last_seen_at FROM project_file_fingerprints WHERE project_id = ?`, projectID).Scan(&rows).Error; err != nil {
		return nil, err
	}
	result := make(map[string]time.Time, len(rows))
	for _, row := range rows {
		result[row.FilePath] = row.LastSeenAt
	}
	return result, nil
}

func queryPackageNodeCount(ctx context.Context, client mvpGateGraphReader, projectID string) (int64, error) {
	result, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (n:Entity:Package)
			WHERE n.project_id = $projectId
			RETURN count(n) AS total
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		raw, _ := record.Get("total")
		return toInt64(raw), nil
	})
	if err != nil {
		return 0, err
	}
	return result.(int64), nil
}

func queryCallsEdgeCount(ctx context.Context, client mvpGateGraphReader, projectID string) (int64, error) {
	result, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r:CALLS]->(b:Entity {project_id: $projectId})
			RETURN count(r) AS total
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		record, err := cursor.Single(ctx)
		if err != nil {
			return nil, err
		}
		raw, _ := record.Get("total")
		return toInt64(raw), nil
	})
	if err != nil {
		return 0, err
	}
	return result.(int64), nil
}

func queryRelationTypes(ctx context.Context, client mvpGateGraphReader, projectID string) ([]string, error) {
	result, err := client.ExecuteRead(ctx, func(tx neo4jdriver.ManagedTransaction) (any, error) {
		cursor, err := tx.Run(ctx, `
			MATCH (a:Entity {project_id: $projectId})-[r]->(b:Entity {project_id: $projectId})
			RETURN DISTINCT type(r) AS relType
		`, map[string]any{"projectId": projectID})
		if err != nil {
			return nil, err
		}
		relTypes := make([]string, 0)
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
		return nil, err
	}
	typed, ok := result.([]string)
	if !ok {
		return nil, fmt.Errorf("unexpected neo4j result type %T", result)
	}
	return typed, nil
}

func canonicalRelationTypes() map[string]struct{} {
	types := make(map[string]struct{}, len(ir1.EdgeType_name))
	for raw, name := range ir1.EdgeType_name {
		if raw == 0 || name == "EDGE_TYPE_UNSPECIFIED" {
			continue
		}
		relType := neo4jclient.RelationName(ir1.EdgeType(raw))
		if relType == "" {
			continue
		}
		types[relType] = struct{}{}
	}
	return types
}

func toInt64(v any) int64 {
	switch typed := v.(type) {
	case int:
		return int64(typed)
	case int8:
		return int64(typed)
	case int16:
		return int64(typed)
	case int32:
		return int64(typed)
	case int64:
		return typed
	case uint:
		return int64(typed)
	case uint8:
		return int64(typed)
	case uint16:
		return int64(typed)
	case uint32:
		return int64(typed)
	case uint64:
		return int64(typed)
	case float32:
		return int64(typed)
	case float64:
		return int64(typed)
	case string:
		n, err := strconv.ParseInt(typed, 10, 64)
		if err != nil {
			return 0
		}
		return n
	default:
		return 0
	}
}
