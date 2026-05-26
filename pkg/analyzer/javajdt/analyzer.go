package javajdt

import (
	"context"
	"fmt"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/pkg/analyzer/lsp"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
	"google.golang.org/protobuf/types/known/timestamppb"
)

const analyzerVersion = "javajdt-w3"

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

	select {
	case <-time.After(workspaceReadyDelay):
	case <-ctx.Done():
		return nil, ctx.Err()
	}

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

		nodes, pkgName := parseDocumentSymbols(rawSymbols, javaFile, rootDir)
		result.Nodes = append(result.Nodes, nodes...)
		if pkgName != "" && !packages[pkgName] {
			result.Nodes = append(result.Nodes, packageNode(pkgName))
			packages[pkgName] = true
		}
		result.Nodes = append(result.Nodes, fileNode(javaFile, rootDir, pkgName))
	}

	shutdownCtx, cancelShutdown := lspTimeoutContext(ctx)
	if err := client.Shutdown(shutdownCtx); err != nil {
		cancelShutdown()
		return nil, fmt.Errorf("shutdown jdt.ls: %w", err)
	}
	cancelShutdown()

	result.Metrics.TotalFiles = int64(len(javaFiles))
	result.Metrics.TotalNodes = int64(len(result.Nodes))
	result.Metrics.TotalEdges = int64(len(result.Edges))
	result.Metrics.DurationMs = time.Since(startedAt).Milliseconds()
	result.Metrics.NodesByType = countNodesByType(result.Nodes)
	result.Metrics.EdgesByType = map[string]int64{}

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
