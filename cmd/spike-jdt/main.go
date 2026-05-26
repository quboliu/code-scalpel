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

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/javajdt"
)

func main() {
	var (
		rootDir = flag.String("root", "/workspace/example/testdata/java-spike", "java source root")
		outFile = flag.String("out", "", "snapshot output path (empty = stdout)")
		timeout = flag.Duration("timeout", 5*time.Minute, "analysis timeout")
	)
	flag.Parse()

	cfg := javajdt.DefaultConfig()
	if lsHome := os.Getenv("JDT_LS_HOME"); lsHome != "" {
		cfg.JdtLsHome = lsHome
	}

	analyzer := javajdt.New(cfg)
	ctx, cancel := context.WithTimeout(context.Background(), *timeout)
	defer cancel()

	started := time.Now()
	result, err := analyzer.Analyze(ctx, *rootDir)
	if err != nil {
		log.Fatalf("analyze failed: %v", err)
	}
	log.Printf("analyze finished: nodes=%d edges=%d in %v",
		len(result.Nodes), len(result.Edges), time.Since(started))

	payload, err := json.MarshalIndent(result, "", "  ")
	if err != nil {
		log.Fatalf("marshal failed: %v", err)
	}

	if *outFile == "" {
		fmt.Println(string(payload))
		return
	}
	if err := os.MkdirAll(filepath.Dir(*outFile), 0o755); err != nil {
		log.Fatalf("mkdir output dir failed: %v", err)
	}
	if err := os.WriteFile(*outFile, payload, 0o644); err != nil {
		log.Fatalf("write snapshot failed: %v", err)
	}
	log.Printf("snapshot saved: %s", *outFile)
}
