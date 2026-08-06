package main

import (
	"fmt"
	"os"
	"strings"
)

var version = "dev"

var cliCommands = map[string]func([]string) error{
	"admin":    runAdminCommand,
	"auth":     runAuthCommand,
	"config":   runConfigCommand,
	"jobs":     runJobsCommand,
	"projects": runProjectsCommand,
}

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "Error: %v\n", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) == 0 {
		return runLegacyAnalysisCLI(args)
	}

	switch args[0] {
	case "help", "--help", "-h":
		printRootUsage()
		return nil
	case "version", "--version":
		fmt.Printf("code-scalpel version %s\n", version)
		return nil
	}

	if isLegacyAnalysisInvocation(args[0]) {
		return runLegacyAnalysisCLI(args)
	}

	handler, ok := cliCommands[args[0]]
	if !ok {
		printRootUsage()
		return fmt.Errorf("unknown command %q", args[0])
	}

	return handler(args[1:])
}

func isLegacyAnalysisInvocation(firstArg string) bool {
	if strings.HasPrefix(firstArg, "-") {
		return true
	}
	_, ok := cliCommands[firstArg]
	return !ok
}

func printRootUsage() {
	fmt.Println(`code-scalpel: semantic analysis and platform CLI

Usage:
  code-scalpel [legacy analysis flags]
  code-scalpel <command> <subcommand> [flags]

Platform commands:
  admin      Run database-backed maintenance commands
  auth       Register, login, inspect session, logout
  config     Manage CLI config (API base URL and token)
  projects   Manage projects, uploads, analysis, graph, files
  jobs       Inspect analysis jobs

Examples:
  code-scalpel auth login --email admin@codescalpel.local --password Admin123456!
  code-scalpel admin backfill-artifact-diagrams --dry-run
  code-scalpel projects list --include-public
  code-scalpel projects upload <project-id> --file ./source.zip
  code-scalpel projects analyze <project-id> --language go --wait
  code-scalpel projects graph <project-id> --output graph.json --json

Legacy offline analysis examples:
  code-scalpel -lang=go -dir=./example/sample_project -format=text
  code-scalpel -lang=java -dir=./example/testdata/java -format=ir-json`)
}
