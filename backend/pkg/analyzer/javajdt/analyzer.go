package javajdt

import (
	"context"
	"encoding/json"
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

const analyzerVersion = "javajdt-w6"

var (
	workspaceReadyDelay = 5 * time.Second
	lspRequestTimeout   = 30 * time.Second
)

// JdtAnalyzer runs Eclipse JDT LS and produces Java IR nodes from DocumentSymbol.
type JdtAnalyzer struct {
	cfg JdtConfig
}

// JdtConfig configures the Java JDT language server process.
type JdtConfig struct {
	JdtLsHome string
	JavaCmd   string
	Workspace string
	HeapMax   string
}

// DefaultConfig returns production defaults for the worker-java container.
func DefaultConfig() JdtConfig {
	return JdtConfig{
		JdtLsHome: "/opt/jdt.ls",
		JavaCmd:   "java",
		Workspace: "/tmp/jdt-workspace",
		HeapMax:   "512m",
	}
}

// New creates a Java JDT analyzer.
func New(cfg JdtConfig) *JdtAnalyzer {
	return &JdtAnalyzer{cfg: withDefaults(cfg)}
}

// Language returns the analyzer registry key.
func (a *JdtAnalyzer) Language() string {
	return "java-jdt"
}

// SupportedExtensions returns Java source file extensions.
func (a *JdtAnalyzer) SupportedExtensions() []string {
	return []string{".java"}
}

// Analyze starts jdt.ls, initializes LSP, then maps Java DocumentSymbol trees to IR nodes.
func (a *JdtAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
	startedAt := time.Now()

	rootDir, err := filepath.Abs(rootDir)
	if err != nil {
		return nil, fmt.Errorf("resolve root dir: %w", err)
	}

	cmd, args, err := buildJdtCommand(a.cfg)
	if err != nil {
		return nil, err
	}
	client, err := lsp.NewClient(cmd, args)
	if err != nil {
		return nil, fmt.Errorf("start jdt.ls: %w", err)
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
		return nil, fmt.Errorf("initialize jdt.ls: %w", err)
	}
	cancelInit()

	waitJdtReady(ctx, client, workspaceReadyDelay)

	javaFiles, err := walkJavaFiles(rootDir)
	if err != nil {
		return nil, err
	}

	result := &irv1.AnalysisResult{
		Language:        "java",
		AnalyzerVersion: analyzerVersion,
		AnalyzedAt:      timestamppb.New(time.Now()),
		Nodes:           make([]*irv1.Node, 0),
		Edges:           []*irv1.Edge{},
		Metrics:         &irv1.AnalysisMetrics{},
	}

	packages := make(map[string]bool)
	for _, javaFile := range javaFiles {
		if err := ctx.Err(); err != nil {
			return nil, err
		}

		fileURI, err := pathToFileURI(javaFile)
		if err != nil {
			log.Printf("javajdt: skip %s: %v", javaFile, err)
			continue
		}
		contents, err := os.ReadFile(javaFile)
		if err != nil {
			log.Printf("javajdt: read %s: %v", javaFile, err)
			continue
		}
		if err := client.Notify("textDocument/didOpen", map[string]any{
			"textDocument": map[string]any{
				"uri":        fileURI,
				"languageId": "java",
				"version":    1,
				"text":       string(contents),
			},
		}); err != nil {
			log.Printf("javajdt: didOpen %s: %v", javaFile, err)
			continue
		}

		reqCtx, cancelReq := lspTimeoutContext(ctx)
		rawSymbols, err := client.Request(reqCtx, "textDocument/documentSymbol", map[string]any{
			"textDocument": map[string]any{"uri": fileURI},
		})
		cancelReq()
		if err != nil {
			log.Printf("javajdt: documentSymbol %s: %v", javaFile, err)
			continue
		}

		parseResult, err := parseDocumentSymbols(rawSymbols, javaFile, rootDir)
		if err != nil {
			log.Printf("javajdt: parse document symbols %s: %v", javaFile, err)
			continue
		}
		if filepath.Base(javaFile) == "module-info.java" && !hasModuleNode(parseResult.Nodes) {
			if module := moduleNodeFromSource(contents, javaFile, rootDir); module != nil {
				parseResult.Nodes = append(parseResult.Nodes, module)
			}
		}
		result.Nodes = append(result.Nodes, parseResult.Nodes...)
		result.Edges = append(result.Edges, parseResult.Edges...)

		file := fileNode(javaFile, rootDir, parseResult.PackageName)
		if parseResult.PackageName != "" && !packages[parseResult.PackageName] {
			result.Nodes = append(result.Nodes, packageNode(parseResult.PackageName))
			packages[parseResult.PackageName] = true
		}
		result.Nodes = append(result.Nodes, file)

		if parseResult.PackageName != "" {
			result.Edges = append(result.Edges, staticEdge("pkg:"+parseResult.PackageName, file.Id, irv1.EdgeType_EDGE_TYPE_CONTAINS))
		}
		for _, node := range parseResult.Nodes {
			if isTopLevelType(node) {
				result.Edges = append(result.Edges, staticEdge(file.Id, node.Id, irv1.EdgeType_EDGE_TYPE_DECLARES))
			}
		}

		importEdges, err := parseImports(javaFile, file.Id)
		if err != nil {
			log.Printf("javajdt: imports %s: %v", javaFile, err)
		}
		result.Edges = append(result.Edges, importEdges...)
		result.Edges = append(result.Edges, parseMethodSignatures(parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseFieldSignatures(parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseGenericBounds(parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseCastExprs(contents, file, parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseCaptures(contents, file, parseResult.Nodes)...)
		result.Edges = append(result.Edges, parseExpressionEdges(contents, file, parseResult.Nodes)...)

		for _, node := range parseResult.Nodes {
			if !isTypeHierarchySource(node) {
				continue
			}
			lineStart, charStart := nodePosition(node)
			edges, err := fetchTypeHierarchy(ctx, client, javaFile, node, lineStart, charStart)
			if err != nil {
				log.Printf("javajdt: typeHierarchy %s %s: %v", javaFile, node.Id, err)
				continue
			}
			result.Edges = append(result.Edges, edges...)
		}
		for _, node := range parseResult.Nodes {
			if node.Type != irv1.NodeType_NODE_TYPE_METHOD {
				continue
			}
			lineStart, charStart := nodePosition(node)
			callCtx, cancelCall := lspTimeoutContext(ctx)
			edges, err := fetchOutgoingCalls(callCtx, client, javaFile, node, lineStart-1, charStart-1)
			cancelCall()
			if err != nil {
				log.Printf("javajdt: callHierarchy %s %s: %v", javaFile, node.Id, err)
				continue
			}
			result.Edges = append(result.Edges, edges...)
		}
	}

	// shutdown must use a fresh background context: parent ctx may already be
	// exhausted after a long Analyze run, but jdt.ls still deserves a clean exit.
	// Shutdown failure must NOT discard the Analyze result — IR data is the deliverable.
	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), lspRequestTimeout)
	if err := client.Shutdown(shutdownCtx); err != nil {
		log.Printf("javajdt: shutdown jdt.ls failed (non-fatal, preserving IR): %v", err)
	}
	cancelShutdown()

	result.Metrics.TotalFiles = int64(len(javaFiles))
	result.Metrics.TotalNodes = int64(len(result.Nodes))
	result.Metrics.TotalEdges = int64(len(result.Edges))
	result.Metrics.DurationMs = time.Since(startedAt).Milliseconds()
	result.Metrics.NodesByType = countNodesByType(result.Nodes)
	result.Metrics.EdgesByType = countEdgesByType(result.Edges)

	return result, nil
}

func withDefaults(cfg JdtConfig) JdtConfig {
	defaults := DefaultConfig()
	if cfg.JdtLsHome == "" {
		cfg.JdtLsHome = defaults.JdtLsHome
	}
	if cfg.JavaCmd == "" {
		cfg.JavaCmd = defaults.JavaCmd
	}
	if cfg.Workspace == "" {
		cfg.Workspace = defaults.Workspace
	}
	if cfg.HeapMax == "" {
		cfg.HeapMax = defaults.HeapMax
	}
	return cfg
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

func waitJdtReady(ctx context.Context, client *lsp.Client, timeout time.Duration) {
	deadline := time.NewTimer(timeout)
	defer deadline.Stop()

	notifCh := client.Notifications()
	for {
		select {
		case n, ok := <-notifCh:
			if !ok {
				return
			}
			if n.Method != "language/status" {
				continue
			}
			var params struct {
				Type    string `json:"type"`
				Message string `json:"message"`
			}
			if err := json.Unmarshal(n.Params, &params); err != nil {
				continue
			}
			if params.Type == "Ready" || params.Type == "Started" {
				return
			}
		case <-deadline.C:
			log.Printf("javajdt: workspaceReady timeout (%v), fallback to documentSymbol", timeout)
			return
		case <-ctx.Done():
			return
		}
	}
}

func packageNode(pkgName string) *irv1.Node {
	return &irv1.Node{
		Id:            "pkg:" + pkgName,
		Type:          irv1.NodeType_NODE_TYPE_PACKAGE,
		Name:          pkgName,
		QualifiedName: pkgName,
		Properties:    map[string]string{"package": pkgName},
	}
}

func fileNode(javaFile, rootDir, pkgName string) *irv1.Node {
	relPath := relativePath(rootDir, javaFile)
	return &irv1.Node{
		Id:            "file:" + javaFile,
		Type:          irv1.NodeType_NODE_TYPE_FILE,
		Name:          filepath.Base(javaFile),
		QualifiedName: relPath,
		Location:      &irv1.Location{FilePath: relPath},
		Properties: map[string]string{
			"file_path": javaFile,
			"package":   pkgName,
		},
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

func isTopLevelType(node *irv1.Node) bool {
	if node == nil || node.Properties["parent_id"] != "" {
		return false
	}
	switch node.Type {
	case irv1.NodeType_NODE_TYPE_MODULE, irv1.NodeType_NODE_TYPE_CLASS, irv1.NodeType_NODE_TYPE_INTERFACE, irv1.NodeType_NODE_TYPE_ENUM:
		return true
	default:
		return false
	}
}

func isTypeHierarchySource(node *irv1.Node) bool {
	if node == nil {
		return false
	}
	switch node.Type {
	case irv1.NodeType_NODE_TYPE_CLASS, irv1.NodeType_NODE_TYPE_INTERFACE:
		return true
	default:
		return false
	}
}

func nodePosition(node *irv1.Node) (int, int) {
	lineStart := 1
	charStart := 1
	if node == nil {
		return lineStart, charStart
	}
	if v, err := strconv.Atoi(node.Properties["line_start"]); err == nil && v > 0 {
		lineStart = v
	}
	if v, err := strconv.Atoi(node.Properties["column_start"]); err == nil && v > 0 {
		charStart = v
	}
	return lineStart, charStart
}
