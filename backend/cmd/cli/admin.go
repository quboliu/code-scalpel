package main

import (
	"context"
	"flag"
	"fmt"
	"github.com/google/uuid"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmextraction"
	"os"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/database"
	"github.com/quboliu/code-scalpel/backend/pkg/artifact"
	neo4jclient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

func runAdminCommand(args []string) error {
	if len(args) == 0 {
		printAdminUsage()
		return nil
	}
	switch args[0] {
	case "retry-paradigm":
		return runRetryParadigm(args[1:])
	case "backfill-artifact-diagrams":
		return runBackfillArtifactDiagramsCommand(args[1:])
	default:
		printAdminUsage()
		return fmt.Errorf("unknown admin subcommand %q", args[0])
	}
}

func runBackfillArtifactDiagramsCommand(args []string) error {
	fs := flag.NewFlagSet("admin backfill-artifact-diagrams", flag.ContinueOnError)
	fs.SetOutput(os.Stderr)
	dryRun := fs.Bool("dry-run", false, "Scan and report planned changes without updating database rows")
	jsonOut := fs.Bool("json", false, "Print JSON report")
	skipNeo4j := fs.Bool("skip-neo4j", false, "Do not use Neo4j evidence for deterministic redraw")
	timeout := fs.Duration("timeout", 10*time.Minute, "Backfill timeout")
	if err := fs.Parse(args); err != nil {
		return err
	}

	cfg, err := config.Load()
	if err != nil {
		return err
	}
	db, err := database.Connect(cfg.Database)
	if err != nil {
		return err
	}
	if sqlDB, err := db.DB(); err == nil {
		defer sqlDB.Close()
	}

	var evidenceLoader artifact.ProjectEvidenceLoader
	var neo4j *neo4jclient.Client
	if !*skipNeo4j {
		neo4j, err = neo4jclient.NewClient(cfg.Neo4j)
		if err != nil {
			return err
		}
		defer neo4j.Close(context.Background())
		evidenceLoader = artifact.NewNeo4jProjectStructureLoader(neo4j)
	}

	ctx, cancel := context.WithTimeout(context.Background(), *timeout)
	defer cancel()

	report, err := artifact.BackfillArtifactMermaidDiagrams(ctx, artifact.NewGormMermaidBackfillStore(db), evidenceLoader, artifact.MermaidBackfillOptions{DryRun: *dryRun})
	if err != nil {
		return err
	}
	if *jsonOut {
		return printJSON(report)
	}
	fmt.Printf("artifact mermaid backfill complete (dry_run=%t)\n", report.DryRun)
	fmt.Printf("scanned=%d valid=%d salvaged=%d deterministic=%d placeholder=%d marked_failed=%d skipped_backend_unavailable=%d\n",
		report.Scanned,
		report.AlreadyValid,
		report.Salvaged,
		report.RegeneratedDeterministic,
		report.Placeholder,
		report.MarkedFailed,
		report.SkippedBackendUnavailable,
	)
	return nil
}

func runRetryParadigm(args []string) error {
	if len(args) != 1 {
		return fmt.Errorf("usage: code-scalpel admin retry-paradigm <exhausted-job-id>")
	}
	id, err := uuid.Parse(args[0])
	if err != nil {
		return err
	}
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	db, err := database.Connect(cfg.Database)
	if err != nil {
		return err
	}
	if conn, err := db.DB(); err == nil {
		defer conn.Close()
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	queued, err := paradigmextraction.NewQueue(db).RetryExhausted(ctx, id)
	if err != nil {
		return err
	}
	fmt.Printf("previous_job=%s queued=%t\n", id, queued)
	return nil
}

func printAdminUsage() {
	fmt.Println(`Usage:
  code-scalpel admin retry-paradigm <exhausted-job-id>
  code-scalpel admin backfill-artifact-diagrams [--dry-run] [--skip-neo4j] [--json] [--timeout 10m]`)
}
