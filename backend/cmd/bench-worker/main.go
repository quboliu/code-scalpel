package main

import (
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/golang"
)

type workerConfig struct {
	scenario string
	runs     int
	output   string
	fixture  string
	timeout  time.Duration
}

type workerResult struct {
	Tool                         string         `json:"tool"`
	Scenario                     string         `json:"scenario"`
	GitSHA                       string         `json:"git_sha"`
	Runs                         int            `json:"runs"`
	StartedAt                    time.Time      `json:"started_at"`
	EndedAt                      time.Time      `json:"ended_at"`
	Fixture                      string         `json:"fixture"`
	FingerprintMedianMS          float64        `json:"fingerprint_median_ms"`
	FingerprintP95MS             float64        `json:"fingerprint_p95_ms"`
	AnalyzeMedianSeconds         float64        `json:"analyze_median_seconds"`
	AnalyzeP95MS                 float64        `json:"analyze_p95_ms"`
	P95MS                        float64        `json:"p95_ms"`
	NodeCount                    int            `json:"node_count"`
	EdgeCount                    int            `json:"edge_count"`
	FingerprintRunDurationsMS    []float64      `json:"fingerprint_run_durations_ms"`
	AnalyzeRunDurationsSeconds   []float64      `json:"analyze_run_durations_seconds"`
	FingerprintDigest            string         `json:"fingerprint_digest"`
	AdditionalBenchmarkRunFields map[string]any `json:"metrics"`
}

func main() {
	cfg := parseWorkerConfig()
	if err := runWorkerBench(cfg); err != nil {
		fmt.Fprintf(os.Stderr, "bench-worker: %v\n", err)
		os.Exit(1)
	}
}

func parseWorkerConfig() workerConfig {
	var cfg workerConfig
	flag.StringVar(&cfg.scenario, "scenario", "gin", "benchmark scenario")
	flag.IntVar(&cfg.runs, "runs", 3, "number of fingerprint runs")
	flag.StringVar(&cfg.output, "output", "", "output JSON path")
	flag.StringVar(&cfg.fixture, "fixture", "", "source zip path (required; keep benchmark payloads outside the repository)")
	flag.DurationVar(&cfg.timeout, "timeout", 10*time.Minute, "analyze timeout")
	flag.Parse()
	return cfg
}

func runWorkerBench(cfg workerConfig) error {
	if cfg.runs <= 0 {
		return errors.New("--runs must be greater than zero")
	}
	if cfg.scenario != "gin" {
		return fmt.Errorf("unsupported scenario %q", cfg.scenario)
	}

	started := time.Now().UTC()
	repoRoot, err := repoRoot()
	if err != nil {
		return err
	}

	fixture := strings.TrimSpace(cfg.fixture)
	if fixture == "" {
		return errors.New("--fixture is required; benchmark payloads must be supplied from outside the repository")
	}
	if !filepath.IsAbs(fixture) {
		fixture = filepath.Join(repoRoot, fixture)
	}

	tmpDir, err := os.MkdirTemp("", "codescalpel-bench-worker-*")
	if err != nil {
		return fmt.Errorf("create temp dir: %w", err)
	}
	defer os.RemoveAll(tmpDir)

	workspace := filepath.Join(tmpDir, "workspace")
	if err := unzip(fixture, workspace); err != nil {
		return err
	}

	fingerprintDurations, digest, err := runFingerprintBench(workspace, cfg.runs)
	if err != nil {
		return err
	}

	analyzeSeconds, nodeCount, edgeCount, err := runAnalyzeBench(workspace, cfg.timeout)
	if err != nil {
		return err
	}

	ended := time.Now().UTC()
	analyzeDurations := []float64{analyzeSeconds}
	result := workerResult{
		Tool:                       "bench-worker",
		Scenario:                   cfg.scenario,
		GitSHA:                     gitSHA(repoRoot),
		Runs:                       cfg.runs,
		StartedAt:                  started,
		EndedAt:                    ended,
		Fixture:                    fixture,
		FingerprintMedianMS:        percentile(fingerprintDurations, 50),
		FingerprintP95MS:           percentile(fingerprintDurations, 95),
		AnalyzeMedianSeconds:       percentile(analyzeDurations, 50),
		AnalyzeP95MS:               percentile(analyzeDurations, 95) * 1000,
		P95MS:                      percentile(fingerprintDurations, 95),
		NodeCount:                  nodeCount,
		EdgeCount:                  edgeCount,
		FingerprintRunDurationsMS:  fingerprintDurations,
		AnalyzeRunDurationsSeconds: analyzeDurations,
		FingerprintDigest:          digest,
		AdditionalBenchmarkRunFields: map[string]any{
			"fingerprint_p95_ms":   percentile(fingerprintDurations, 95),
			"analyze_p95_ms":       percentile(analyzeDurations, 95) * 1000,
			"analyze_node_count":   nodeCount,
			"analyze_edge_count":   edgeCount,
			"total_wall_clock_sec": ended.Sub(started).Seconds(),
		},
	}

	output := cfg.output
	if output == "" {
		output = filepath.Join(repoRoot, "runs", fmt.Sprintf("worker-bench-%s.json", started.Format("20060102150405")))
	}
	return writeJSON(output, result)
}

func runFingerprintBench(root string, runs int) ([]float64, string, error) {
	durations := make([]float64, 0, runs)
	digest := ""
	for i := 0; i < runs; i++ {
		start := time.Now()
		got, err := fingerprintTree(root)
		if err != nil {
			return nil, "", err
		}
		durations = append(durations, float64(time.Since(start).Microseconds())/1000)
		if digest == "" {
			digest = got
		}
	}
	return durations, digest, nil
}

func runAnalyzeBench(root string, timeout time.Duration) (float64, int, int, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	analyzer := golang.NewSSAAnalyzer()
	start := time.Now()
	result, err := analyzer.Analyze(ctx, root)
	if err != nil {
		return 0, 0, 0, fmt.Errorf("analyze workspace: %w", err)
	}

	return time.Since(start).Seconds(), len(result.GetNodes()), len(result.GetEdges()), nil
}

func fingerprintTree(root string) (string, error) {
	var files []string
	if err := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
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
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if info.Mode().IsRegular() {
			files = append(files, path)
		}
		return nil
	}); err != nil {
		return "", fmt.Errorf("walk workspace: %w", err)
	}

	sort.Strings(files)
	treeHash := sha256.New()
	for _, path := range files {
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return "", err
		}
		fileHash, err := hashFile(path)
		if err != nil {
			return "", err
		}
		_, _ = treeHash.Write([]byte(filepath.ToSlash(rel)))
		_, _ = treeHash.Write([]byte{0})
		_, _ = treeHash.Write([]byte(fileHash))
		_, _ = treeHash.Write([]byte{0})
	}
	return hex.EncodeToString(treeHash.Sum(nil)), nil
}

func hashFile(path string) (string, error) {
	file, err := os.Open(path)
	if err != nil {
		return "", err
	}
	defer file.Close()

	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return "", err
	}
	return hex.EncodeToString(hash.Sum(nil)), nil
}

func unzip(src, dst string) error {
	reader, err := zip.OpenReader(src)
	if err != nil {
		return fmt.Errorf("open fixture zip %s: %w", src, err)
	}
	defer reader.Close()

	if err := os.MkdirAll(dst, 0o755); err != nil {
		return fmt.Errorf("create workspace: %w", err)
	}

	cleanDst, err := filepath.Abs(dst)
	if err != nil {
		return err
	}

	for _, file := range reader.File {
		target := filepath.Join(cleanDst, file.Name)
		if !strings.HasPrefix(target, cleanDst+string(os.PathSeparator)) && target != cleanDst {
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

		srcFile, err := file.Open()
		if err != nil {
			return err
		}
		dstFile, err := os.OpenFile(target, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, file.Mode())
		if err != nil {
			srcFile.Close()
			return err
		}
		_, copyErr := io.Copy(dstFile, srcFile)
		closeErr := dstFile.Close()
		srcFile.Close()
		if copyErr != nil {
			return copyErr
		}
		if closeErr != nil {
			return closeErr
		}
	}
	return nil
}

func repoRoot() (string, error) {
	out, err := exec.Command("git", "rev-parse", "--show-toplevel").Output()
	if err != nil {
		wd, wdErr := os.Getwd()
		if wdErr != nil {
			return "", fmt.Errorf("git rev-parse failed: %w", err)
		}
		return wd, nil
	}
	return strings.TrimSpace(string(out)), nil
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
