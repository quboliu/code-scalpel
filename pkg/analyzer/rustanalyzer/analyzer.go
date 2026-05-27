package rustanalyzer

import (
	"context"
	"fmt"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/types/known/timestamppb"
)

const analyzerVersion = "rustanalyzer-w10"

var (
	workspaceReadyDelay = 5 * time.Second
	lspRequestTimeout   = 30 * time.Second
)

// RustAnalyzerAnalyzer runs rust-analyzer and produces Rust IR from LSP DocumentSymbol.
type RustAnalyzerAnalyzer struct {
	cfg RaConfig
}

// RaConfig configures rust-analyzer.
type RaConfig struct {
	RaCmd       string
	MaxMemoryMB int
}

// DefaultConfig returns production defaults for rust-analyzer.
func DefaultConfig() RaConfig {
	return RaConfig{
		RaCmd:       "rust-analyzer",
		MaxMemoryMB: 1024,
	}
}

// New creates a rust-analyzer analyzer.
func New(cfg RaConfig) *RustAnalyzerAnalyzer {
	return &RustAnalyzerAnalyzer{cfg: withDefaults(cfg)}
}

// Language returns the analyzer registry key.
func (a *RustAnalyzerAnalyzer) Language() string {
	return "rust-analyzer"
}

// SupportedExtensions returns Rust source file extensions.
func (a *RustAnalyzerAnalyzer) SupportedExtensions() []string {
	return []string{".rs"}
}

// Analyze starts rust-analyzer, opens Rust files, requests DocumentSymbol, then maps symbols to IR nodes.
func (a *RustAnalyzerAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()

	rootDir, err := filepath.Abs(rootDir)
	if err != nil {
		return nil, fmt.Errorf("resolve root dir: %w", err)
	}

	rustFiles, err := walkRustFiles(rootDir)
	if err != nil {
		return nil, err
	}

	result := emptyResult(startedAt, len(rustFiles))
	if len(rustFiles) == 0 {
		return result, nil
	}
	crateName := crateNameFromCargo(rootDir)

	cmd, args, err := buildRustAnalyzerCommand(a.cfg)
	if err != nil {
		return nil, err
	}
	client, err := lsp.NewClient(cmd, args)
	if err != nil {
		return nil, fmt.Errorf("start rust-analyzer: %w", err)
	}
	defer func() {
		_ = client.Close()
	}()

	rootURI, err := pathToFileURI(rootDir)
	if err != nil {
		return nil, err
	}

	initCtx, cancelInit := lspTimeoutContext(ctx)
	if _, err := client.Initialize(initCtx, rootURI, map[string]any{}); err != nil {
		cancelInit()
		return nil, fmt.Errorf("initialize rust-analyzer: %w", err)
	}
	cancelInit()
	waitRustReady(ctx, client, workspaceReadyDelay)

	for _, rustFile := range rustFiles {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		parseResult, contents, err := a.openAndRequestSymbols(ctx, client, rustFile, rootDir, crateName)
		if err != nil {
			log.Printf("rustanalyzer: document symbols %s: %v", rustFile, err)
			continue
		}
		file := fileNode(rustFile, rootDir, crateName)
		result.Nodes = append(result.Nodes, file)
		result.Nodes = append(result.Nodes, moduleNodeFromFile(rustFile, rootDir, crateName))
		result.Nodes = append(result.Nodes, parseResult.Nodes...)
		result.Edges = append(result.Edges, parseResult.Edges...)
		result.Edges = append(result.Edges, containsEdges(parseResult.Nodes, file)...)
		result.Edges = append(result.Edges, declaresEdges(parseResult.Nodes, file)...)
		result.Edges = append(result.Edges, parseImports(contents, file)...)
		result.Edges = append(result.Edges, implementsEdges(contents, file, parseResult.Nodes)...)
		result.Edges = append(result.Edges, extendsEdges(contents, file, parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseMethodSignatures(parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseFieldSignatures(parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseGenericBounds(contents, parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseTypeAssertions(contents, file, parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseConversions(contents, file, parseResult.Nodes)...)

		indexRustCallHierarchyTargets(parseResult.Nodes)
		for _, node := range parseResult.Nodes {
			if node.Type != irv1.NodeType_NODE_TYPE_METHOD && node.Type != irv1.NodeType_NODE_TYPE_FUNCTION {
				continue
			}
			lineStart, _ := strconv.Atoi(node.Properties["line_start"])
			charStart, _ := strconv.Atoi(node.Properties["column_start"])
			callCtx, cancelCall := lspTimeoutContext(ctx)
			edges, err := fetchRustOutgoingCalls(callCtx, client, rustFile, node, lineStart-1, charStart-1)
			cancelCall()
			if err != nil {
				log.Printf("rustanalyzer: callHierarchy %s %s: %v", rustFile, node.Id, err)
				continue
			}
			result.Edges = append(result.Edges, edges...)
		}
	}

	shutdownCtx, cancelShutdown := lspTimeoutContext(ctx)
	if err := client.Shutdown(shutdownCtx); err != nil {
		cancelShutdown()
		return nil, fmt.Errorf("shutdown rust-analyzer: %w", err)
	}
	cancelShutdown()

	finalizeMetrics(result, startedAt)
	return result, nil
}

func withDefaults(cfg RaConfig) RaConfig {
	defaults := DefaultConfig()
	if cfg.RaCmd == "" {
		cfg.RaCmd = defaults.RaCmd
	}
	if cfg.MaxMemoryMB == 0 {
		cfg.MaxMemoryMB = defaults.MaxMemoryMB
	}
	return cfg
}

func (a *RustAnalyzerAnalyzer) openAndRequestSymbols(ctx context.Context, client *lsp.Client, rustFile, rootDir, crateName string) (*ParseResult, []byte, error) {
	fileURI, err := pathToFileURI(rustFile)
	if err != nil {
		return nil, nil, err
	}
	contents, err := os.ReadFile(rustFile)
	if err != nil {
		return nil, nil, fmt.Errorf("read rust file: %w", err)
	}
	if err := client.Notify("textDocument/didOpen", map[string]any{
		"textDocument": map[string]any{
			"uri":        fileURI,
			"languageId": "rust",
			"version":    1,
			"text":       string(contents),
		},
	}); err != nil {
		return nil, nil, fmt.Errorf("didOpen: %w", err)
	}

	reqCtx, cancelReq := lspTimeoutContext(ctx)
	rawSymbols, err := client.Request(reqCtx, "textDocument/documentSymbol", map[string]any{
		"textDocument": map[string]any{"uri": fileURI},
	})
	cancelReq()
	if err != nil {
		return nil, nil, fmt.Errorf("documentSymbol: %w", err)
	}
	parseResult, err := parseDocumentSymbols(rawSymbols, rustFile, rootDir, crateName)
	if err != nil {
		return nil, nil, fmt.Errorf("parse document symbols: %w", err)
	}
	return parseResult, contents, nil
}

func emptyResult(startedAt time.Time, fileCount int) *irv1.AnalysisResult {
	result := &irv1.AnalysisResult{
		Language:        "rust",
		AnalyzerVersion: analyzerVersion,
		AnalyzedAt:      timestamppb.New(time.Now()),
		Nodes:           []*irv1.Node{},
		Edges:           []*irv1.Edge{},
		Metrics: &irv1.AnalysisMetrics{
			TotalFiles: int64(fileCount),
		},
	}
	finalizeMetrics(result, startedAt)
	return result
}

func finalizeMetrics(result *irv1.AnalysisResult, startedAt time.Time) {
	if result.Metrics == nil {
		result.Metrics = &irv1.AnalysisMetrics{}
	}
	result.Metrics.TotalNodes = int64(len(result.Nodes))
	result.Metrics.TotalEdges = int64(len(result.Edges))
	result.Metrics.DurationMs = time.Since(startedAt).Milliseconds()
	result.Metrics.NodesByType = countNodesByType(result.Nodes)
	result.Metrics.EdgesByType = countEdgesByType(result.Edges)
}

func pathToFileURI(path string) (string, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", fmt.Errorf("resolve root dir: %w", err)
	}
	return (&url.URL{Scheme: "file", Path: filepath.ToSlash(abs)}).String(), nil
}

func lspTimeoutContext(parent context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(parent, lspRequestTimeout)
}

func waitRustReady(ctx context.Context, client *lsp.Client, timeout time.Duration) {
	deadline := time.NewTimer(timeout)
	defer deadline.Stop()

	select {
	case _, ok := <-client.Notifications():
		if !ok {
			return
		}
		return
	case <-deadline.C:
		return
	case <-ctx.Done():
		return
	}
}

func countNodesByType(nodes []*irv1.Node) map[string]int64 {
	counts := make(map[string]int64)
	for _, node := range nodes {
		if node == nil {
			continue
		}
		typeName := strings.TrimPrefix(node.Type.String(), "NODE_TYPE_")
		counts[typeName]++
	}
	return counts
}

func countEdgesByType(edges []*irv1.Edge) map[string]int64 {
	counts := make(map[string]int64)
	for _, edge := range edges {
		if edge == nil {
			continue
		}
		typeName := strings.TrimPrefix(edge.Type.String(), "EDGE_TYPE_")
		counts[typeName]++
	}
	return counts
}
