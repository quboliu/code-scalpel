package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

type neo4jConfig struct {
	uri       string
	user      string
	password  string
	database  string
	projectID string
	runs      int
	output    string
	timeout   time.Duration
}

type seedInputs struct {
	PackagePath string
	EntityID    string
	FromID      string
	ToID        string
	Keyword     string
}

type queryCase struct {
	ID     string
	Cypher string
	Params func(seedInputs, string) map[string]any
}

type queryResult struct {
	ID          string    `json:"id"`
	Runs        int       `json:"runs"`
	Errors      int       `json:"errors"`
	MedianMS    float64   `json:"median_ms"`
	P95MS       float64   `json:"p95_ms"`
	P99MS       float64   `json:"p99_ms"`
	LatenciesMS []float64 `json:"latencies_ms,omitempty"`
}

type neo4jBenchResult struct {
	Tool      string         `json:"tool"`
	Scenario  string         `json:"scenario"`
	GitSHA    string         `json:"git_sha"`
	ProjectID string         `json:"project_id"`
	Runs      int            `json:"runs"`
	StartedAt time.Time      `json:"started_at"`
	EndedAt   time.Time      `json:"ended_at"`
	MedianMS  float64        `json:"median_ms"`
	P95MS     float64        `json:"p95_ms"`
	Queries   []queryResult  `json:"queries"`
	Metrics   map[string]any `json:"metrics"`
}

func main() {
	cfg := parseNeo4jConfig()
	if err := runNeo4jBench(cfg); err != nil {
		fmt.Fprintf(os.Stderr, "bench-neo4j: %v\n", err)
		os.Exit(1)
	}
}

func parseNeo4jConfig() neo4jConfig {
	var cfg neo4jConfig
	flag.StringVar(&cfg.uri, "uri", "bolt://localhost:7687", "Neo4j Bolt URI")
	flag.StringVar(&cfg.user, "user", "neo4j", "Neo4j user")
	flag.StringVar(&cfg.password, "password", "", "Neo4j password")
	flag.StringVar(&cfg.database, "database", "", "Neo4j database name")
	flag.StringVar(&cfg.projectID, "project-id", "", "seeded project_id to benchmark")
	flag.IntVar(&cfg.runs, "runs", 100, "runs per query")
	flag.StringVar(&cfg.output, "output", "", "output JSON path")
	flag.DurationVar(&cfg.timeout, "timeout", 30*time.Second, "timeout per query run")
	flag.Parse()
	return cfg
}

func runNeo4jBench(cfg neo4jConfig) error {
	if cfg.projectID == "" {
		return errors.New("--project-id is required")
	}
	if cfg.runs <= 0 {
		return errors.New("--runs must be greater than zero")
	}

	ctx := context.Background()
	driver, err := neo4j.NewDriverWithContext(cfg.uri, neo4j.BasicAuth(cfg.user, cfg.password, ""))
	if err != nil {
		return fmt.Errorf("create driver: %w", err)
	}
	defer driver.Close(ctx)

	if err := driver.VerifyConnectivity(ctx); err != nil {
		return fmt.Errorf("verify connectivity: %w", err)
	}

	started := time.Now().UTC()
	inputs, err := loadSeedInputs(ctx, driver, cfg)
	if err != nil {
		return err
	}

	cases := benchmarkQueries()
	results := make([]queryResult, 0, len(cases))
	allLatencies := make([]float64, 0, len(cases)*cfg.runs)
	for _, query := range cases {
		result := runQueryCase(ctx, driver, cfg, inputs, query)
		results = append(results, result)
		allLatencies = append(allLatencies, result.LatenciesMS...)
	}
	ended := time.Now().UTC()

	output := cfg.output
	if output == "" {
		root := repoRoot()
		output = filepath.Join(root, "runs", fmt.Sprintf("neo4j-bench-%s.json", started.Format("20060102150405")))
	}

	bench := neo4jBenchResult{
		Tool:      "bench-neo4j",
		Scenario:  "neo4j-read-core",
		GitSHA:    gitSHA(repoRoot()),
		ProjectID: cfg.projectID,
		Runs:      cfg.runs,
		StartedAt: started,
		EndedAt:   ended,
		MedianMS:  percentile(allLatencies, 50),
		P95MS:     percentile(allLatencies, 95),
		Queries:   results,
		Metrics: map[string]any{
			"query_count":          len(results),
			"total_wall_clock_sec": ended.Sub(started).Seconds(),
			"seed_package_path":    inputs.PackagePath,
			"seed_entity_id":       inputs.EntityID,
			"seed_from_id":         inputs.FromID,
			"seed_to_id":           inputs.ToID,
			"seed_keyword":         inputs.Keyword,
		},
	}
	return writeJSON(output, bench)
}

func benchmarkQueries() []queryCase {
	return []queryCase{
		{
			ID: "list_packages",
			Cypher: `
				MATCH (p:Package {project_id: $projectId})
				RETURN p.id AS id, p.qualified_name AS qualified_name
				ORDER BY qualified_name
				LIMIT 100
			`,
			Params: func(_ seedInputs, projectID string) map[string]any {
				return map[string]any{"projectId": projectID}
			},
		},
		{
			ID: "search_entities",
			Cypher: `
				CALL db.index.fulltext.queryNodes('entity_fulltext', $keyword)
				YIELD node, score
				WHERE node.project_id = $projectId
				RETURN node.id AS id, score
				LIMIT 20
			`,
			Params: func(inputs seedInputs, projectID string) map[string]any {
				return map[string]any{"projectId": projectID, "keyword": inputs.Keyword}
			},
		},
		{
			ID: "get_entity_detail",
			Cypher: `
				MATCH (e:Entity {project_id: $projectId, id: $entityId})
				RETURN e
			`,
			Params: func(inputs seedInputs, projectID string) map[string]any {
				return map[string]any{"projectId": projectID, "entityId": inputs.EntityID}
			},
		},
		{
			ID: "list_package_contents",
			Cypher: `
				MATCH (p:Package {project_id: $projectId, qualified_name: $packagePath})-[:CONTAINS]->(e)
				RETURN e.id AS id, e.qualified_name AS qualified_name
				LIMIT 100
			`,
			Params: func(inputs seedInputs, projectID string) map[string]any {
				return map[string]any{"projectId": projectID, "packagePath": inputs.PackagePath}
			},
		},
		{
			ID: "get_callers",
			Cypher: `
				MATCH path = (caller)-[:CALLS*1..2]->(callee:Entity {project_id: $projectId, id: $entityId})
				WHERE caller.project_id = $projectId
				RETURN caller.id AS id, length(path) AS depth
				LIMIT 100
			`,
			Params: func(inputs seedInputs, projectID string) map[string]any {
				return map[string]any{"projectId": projectID, "entityId": inputs.EntityID}
			},
		},
		{
			ID: "get_call_path",
			Cypher: `
				MATCH path = shortestPath(
					(a:Entity {project_id: $projectId, id: $fromId})-[:CALLS*..5]->(b:Entity {project_id: $projectId, id: $toId})
				)
				RETURN [n IN nodes(path) | n.id] AS path
			`,
			Params: func(inputs seedInputs, projectID string) map[string]any {
				return map[string]any{"projectId": projectID, "fromId": inputs.FromID, "toId": inputs.ToID}
			},
		},
		{
			ID: "get_call_hotspots",
			Cypher: `
				MATCH (caller)-[:CALLS]->(callee:Entity {project_id: $projectId})
				WHERE caller.project_id = $projectId
				RETURN callee.id AS id, count(caller) AS caller_count
				ORDER BY caller_count DESC
				LIMIT 50
			`,
			Params: func(_ seedInputs, projectID string) map[string]any {
				return map[string]any{"projectId": projectID}
			},
		},
	}
}

func loadSeedInputs(ctx context.Context, driver neo4j.DriverWithContext, cfg neo4jConfig) (seedInputs, error) {
	session := driver.NewSession(ctx, neo4j.SessionConfig{
		DatabaseName: cfg.database,
		AccessMode:   neo4j.AccessModeRead,
	})
	defer session.Close(ctx)

	inputs := seedInputs{Keyword: "main"}
	_, err := session.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		if value, err := querySingleString(ctx, tx, `
			MATCH (p:Package {project_id: $projectId})
			RETURN p.qualified_name AS value
			ORDER BY value
			LIMIT 1
		`, map[string]any{"projectId": cfg.projectID}); err == nil {
			inputs.PackagePath = value
		}

		entityQuery := `
			MATCH (e:Entity {project_id: $projectId})
			WHERE e.id IS NOT NULL
			RETURN e.id AS value
			LIMIT 1
		`
		if value, err := querySingleString(ctx, tx, entityQuery, map[string]any{"projectId": cfg.projectID}); err == nil {
			inputs.EntityID = value
			inputs.Keyword = keywordFromID(value)
		}

		pairQuery := `
			MATCH (a:Entity {project_id: $projectId})-[:CALLS*1..4]->(b:Entity {project_id: $projectId})
			WHERE a.id IS NOT NULL AND b.id IS NOT NULL
			RETURN a.id AS from_id, b.id AS to_id
			LIMIT 1
		`
		result, err := tx.Run(ctx, pairQuery, map[string]any{"projectId": cfg.projectID})
		if err == nil && result.Next(ctx) {
			fromID, _ := result.Record().Get("from_id")
			toID, _ := result.Record().Get("to_id")
			inputs.FromID = fmt.Sprint(fromID)
			inputs.ToID = fmt.Sprint(toID)
		}
		if inputs.FromID == "" {
			inputs.FromID = inputs.EntityID
		}
		if inputs.ToID == "" {
			inputs.ToID = inputs.EntityID
		}
		return nil, nil
	})
	if err != nil {
		return seedInputs{}, fmt.Errorf("load seed inputs: %w", err)
	}
	if inputs.PackagePath == "" || inputs.EntityID == "" {
		return seedInputs{}, errors.New("project has no package/entity seed data")
	}
	return inputs, nil
}

func querySingleString(ctx context.Context, tx neo4j.ManagedTransaction, cypher string, params map[string]any) (string, error) {
	result, err := tx.Run(ctx, cypher, params)
	if err != nil {
		return "", err
	}
	if !result.Next(ctx) {
		return "", errors.New("no rows")
	}
	value, ok := result.Record().Get("value")
	if !ok || value == nil {
		return "", errors.New("empty value")
	}
	return fmt.Sprint(value), result.Err()
}

func runQueryCase(ctx context.Context, driver neo4j.DriverWithContext, cfg neo4jConfig, inputs seedInputs, query queryCase) queryResult {
	latencies := make([]float64, 0, cfg.runs)
	errorsCount := 0
	for i := 0; i < cfg.runs; i++ {
		runCtx, cancel := context.WithTimeout(ctx, cfg.timeout)
		start := time.Now()
		err := executeQuery(runCtx, driver, cfg, query.Cypher, query.Params(inputs, cfg.projectID))
		elapsed := float64(time.Since(start).Microseconds()) / 1000
		cancel()
		if err != nil {
			errorsCount++
			continue
		}
		latencies = append(latencies, elapsed)
	}

	return queryResult{
		ID:          query.ID,
		Runs:        len(latencies),
		Errors:      errorsCount,
		MedianMS:    percentile(latencies, 50),
		P95MS:       percentile(latencies, 95),
		P99MS:       percentile(latencies, 99),
		LatenciesMS: latencies,
	}
}

func executeQuery(ctx context.Context, driver neo4j.DriverWithContext, cfg neo4jConfig, cypher string, params map[string]any) error {
	session := driver.NewSession(ctx, neo4j.SessionConfig{
		DatabaseName: cfg.database,
		AccessMode:   neo4j.AccessModeRead,
	})
	defer session.Close(ctx)

	_, err := session.ExecuteRead(ctx, func(tx neo4j.ManagedTransaction) (any, error) {
		result, err := tx.Run(ctx, cypher, params)
		if err != nil {
			return nil, err
		}
		_, err = result.Collect(ctx)
		return nil, err
	})
	return err
}

func keywordFromID(id string) string {
	replacer := strings.NewReplacer(":", " ", "/", " ", ".", " ", "#", " ", "*", " ")
	fields := strings.Fields(replacer.Replace(id))
	for i := len(fields) - 1; i >= 0; i-- {
		if len(fields[i]) >= 3 {
			return fields[i]
		}
	}
	return "main"
}

func repoRoot() string {
	out, err := exec.Command("git", "rev-parse", "--show-toplevel").Output()
	if err != nil {
		wd, wdErr := os.Getwd()
		if wdErr != nil {
			return "."
		}
		return wd
	}
	return strings.TrimSpace(string(out))
}

func gitSHA(root string) string {
	cmd := exec.Command("git", "rev-parse", "--short", "HEAD")
	cmd.Dir = root
	out, err := cmd.Output()
	if err != nil {
		return "unknown"
	}
	return strings.TrimSpace(string(out))
}

func writeJSON(path string, value any) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return fmt.Errorf("create output dir: %w", err)
	}
	file, err := os.Create(path)
	if err != nil {
		return fmt.Errorf("create output file: %w", err)
	}
	defer file.Close()

	encoder := json.NewEncoder(file)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(value); err != nil {
		return fmt.Errorf("write output json: %w", err)
	}
	fmt.Println(path)
	return nil
}

func percentile(values []float64, p float64) float64 {
	if len(values) == 0 {
		return 0
	}
	sorted := append([]float64(nil), values...)
	sort.Float64s(sorted)
	idx := int((p/100)*float64(len(sorted)-1) + 0.999999)
	if idx < 0 {
		idx = 0
	}
	if idx >= len(sorted) {
		idx = len(sorted) - 1
	}
	return sorted[idx]
}
