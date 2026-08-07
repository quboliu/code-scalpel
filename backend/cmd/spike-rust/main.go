package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/rustanalyzer"
)

func main() {
	os.Exit(run())
}

func run() int {
	var (
		rootDir = flag.String("root", "", "rust source root (required; supply a repository-external fixture)")
		outFile = flag.String("out", "", "snapshot output path (empty = stdout)")
		timeout = flag.Duration("timeout", 5*time.Minute, "analysis timeout")
	)
	flag.Parse()
	if *rootDir == "" {
		log.Printf("-root is required; sample payloads are not stored in this repository")
		return 2
	}

	cfg := rustanalyzer.DefaultConfig()
	if raCmd := os.Getenv("RUST_ANALYZER_CMD"); raCmd != "" {
		cfg.RaCmd = raCmd
	}

	analyzer := rustanalyzer.New(cfg)
	ctx, cancel := context.WithTimeout(context.Background(), *timeout)
	defer cancel()

	started := time.Now()
	result, err := analyzer.Analyze(ctx, *rootDir)
	if err != nil {
		log.Printf("analyze failed: %v", err)
		return 1
	}
	log.Printf("analyze finished: nodes=%d edges=%d in %v",
		len(result.Nodes), len(result.Edges), time.Since(started))

	payload, err := json.MarshalIndent(result, "", "  ")
	if err != nil {
		log.Printf("marshal failed: %v", err)
		return 1
	}

	if *outFile == "" {
		fmt.Println(string(payload))
		return 0
	}
	if err := os.MkdirAll(filepath.Dir(*outFile), 0o755); err != nil {
		log.Printf("mkdir output dir failed: %v", err)
		return 1
	}
	if err := os.WriteFile(*outFile, payload, 0o644); err != nil {
		log.Printf("write snapshot failed: %v", err)
		return 1
	}
	log.Printf("snapshot saved: %s", *outFile)
	return 0
}
