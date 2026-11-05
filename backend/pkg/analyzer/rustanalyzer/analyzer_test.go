package rustanalyzer

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

func TestDefaultConfig(t *testing.T) {
	cfg := DefaultConfig()
	if cfg.RaCmd != "rust-analyzer" {
		t.Fatalf("RaCmd = %q, want rust-analyzer", cfg.RaCmd)
	}
	if cfg.MaxMemoryMB != 1024 {
		t.Fatalf("MaxMemoryMB = %d, want 1024", cfg.MaxMemoryMB)
	}
}

func TestBuildRustAnalyzerCommand(t *testing.T) {
	cmd, args, err := buildRustAnalyzerCommand(RaConfig{RaCmd: "mock-ra"})
	if err != nil {
		t.Fatalf("buildRustAnalyzerCommand() error = %v", err)
	}
	if cmd != "mock-ra" {
		t.Fatalf("cmd = %q, want mock-ra", cmd)
	}
	if len(args) != 0 {
		t.Fatalf("args = %v, want empty", args)
	}
	if RustAnalyzerVersion != "rustup-component-rust-1.93" {
		t.Fatalf("RustAnalyzerVersion = %q", RustAnalyzerVersion)
	}
}

func TestNewAppliesDefaults(t *testing.T) {
	a := New(RaConfig{})
	if a.cfg.RaCmd != "rust-analyzer" {
		t.Fatalf("RaCmd = %q, want rust-analyzer", a.cfg.RaCmd)
	}
	if a.Language() != "rust-analyzer" {
		t.Fatalf("Language() = %q, want rust-analyzer", a.Language())
	}
	if got := a.SupportedExtensions(); len(got) != 1 || got[0] != ".rs" {
		t.Fatalf("SupportedExtensions() = %v, want [.rs]", got)
	}
}

func TestAnalyzeEmptyRustProject(t *testing.T) {
	analyzer := New(RaConfig{RaCmd: filepath.Join(t.TempDir(), "missing-rust-analyzer")})
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	result, err := analyzer.Analyze(ctx, t.TempDir())
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if result.Language != "rust" {
		t.Fatalf("Language = %q, want rust", result.Language)
	}
	if result.AnalyzerVersion != analyzerVersion {
		t.Fatalf("AnalyzerVersion = %q, want %q", result.AnalyzerVersion, analyzerVersion)
	}
	if result.Metrics.TotalFiles != 0 {
		t.Fatalf("TotalFiles = %d, want 0", result.Metrics.TotalFiles)
	}
	if len(result.Nodes) != 0 || len(result.Edges) != 0 {
		t.Fatalf("result len = nodes %d edges %d, want empty", len(result.Nodes), len(result.Edges))
	}
}

func TestAnalyzeDocumentSymbolsWithMockLSP(t *testing.T) {
	mockCmd, logPath := writeMockLSPCommand(t)
	analyzer := New(RaConfig{RaCmd: mockCmd})

	rootDir := t.TempDir()
	srcDir := filepath.Join(rootDir, "src")
	if err := os.MkdirAll(srcDir, 0o755); err != nil {
		t.Fatalf("mkdir src: %v", err)
	}
	source := `use std::collections::HashMap;
use crate::models::User;

pub struct User<T: Clone> {
    id: u64,
    name: String,
    handler: Box<dyn Greeter>,
    marker: T,
}

pub trait BaseGreeter {}

pub trait Greeter: BaseGreeter + ExternalTrait {
    fn greet(&self) -> String;
}

impl Greeter for User {}

pub async fn greet<T: Clone>(name: &str, age: u32) -> User<T>
where T: Clone + BaseGreeter {
    let id = age as u64;
    let converted: User<T> = User::from(name);
    let boxed = converted.into();
    format!("hello {name}")
}
`
	if err := os.WriteFile(filepath.Join(srcDir, "lib.rs"), []byte(source), 0o600); err != nil {
		t.Fatalf("write rust file: %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	startedAt := time.Now()
	result, err := analyzer.Analyze(ctx, rootDir)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if elapsed := time.Since(startedAt); elapsed >= 2*time.Second {
		t.Fatalf("Analyze() took %v, want < 2s with mock ready notification", elapsed)
	}
	if result.Language != "rust" {
		t.Fatalf("Language = %q, want rust", result.Language)
	}
	if result.AnalyzerVersion != analyzerVersion {
		t.Fatalf("AnalyzerVersion = %q, want %q", result.AnalyzerVersion, analyzerVersion)
	}
	if result.Metrics.TotalFiles != 1 {
		t.Fatalf("TotalFiles = %d, want 1", result.Metrics.TotalFiles)
	}
	if result.Metrics.TotalNodes < 10 {
		t.Fatalf("TotalNodes = %d, want >= 10", result.Metrics.TotalNodes)
	}
	edgeTypes := rustEdgeTypes(result.Edges)
	for _, want := range []irv1.EdgeType{
		irv1.EdgeType_EDGE_TYPE_CONTAINS,
		irv1.EdgeType_EDGE_TYPE_DECLARES,
		irv1.EdgeType_EDGE_TYPE_DEFINES,
		irv1.EdgeType_EDGE_TYPE_IMPORTS,
		irv1.EdgeType_EDGE_TYPE_IMPLEMENTS,
		irv1.EdgeType_EDGE_TYPE_EXTENDS,
		irv1.EdgeType_EDGE_TYPE_TYPE_PARAM_OF,
		irv1.EdgeType_EDGE_TYPE_ACCEPTS,
		irv1.EdgeType_EDGE_TYPE_RETURNS,
		irv1.EdgeType_EDGE_TYPE_FIELD_OF_TYPE,
		irv1.EdgeType_EDGE_TYPE_CONSTRAINS,
		irv1.EdgeType_EDGE_TYPE_TYPE_ASSERTS,
		irv1.EdgeType_EDGE_TYPE_CONVERTS_TO,
		irv1.EdgeType_EDGE_TYPE_CALLS,
	} {
		if !edgeTypes[want] {
			t.Fatalf("missing edge type %s; got %v", want, edgeTypes)
		}
	}
	if len(edgeTypes) < 12 {
		t.Fatalf("edge type count = %d, want >= 12: %v", len(edgeTypes), edgeTypes)
	}
	assertRustEdge(t, result.Edges, "file:"+filepath.Join(srcDir, "lib.rs"), "use:std::collections::HashMap", irv1.EdgeType_EDGE_TYPE_IMPORTS)
	assertRustEdge(t, result.Edges, "struct:crate::models::User", "trait:crate::Greeter", irv1.EdgeType_EDGE_TYPE_IMPLEMENTS)
	assertRustEdge(t, result.Edges, "trait:crate::Greeter", "trait:crate::BaseGreeter", irv1.EdgeType_EDGE_TYPE_EXTENDS)
	assertRustEdge(t, result.Edges, "trait:crate::Greeter", "class:ExternalTrait", irv1.EdgeType_EDGE_TYPE_EXTENDS)

	logBytes, err := os.ReadFile(logPath)
	if err != nil {
		t.Fatalf("read mock log: %v", err)
	}
	logText := string(logBytes)
	for _, want := range []string{
		"initialize=1",
		"initialized=1",
		"textDocument/didOpen=1",
		"textDocument/documentSymbol=1",
		"textDocument/prepareCallHierarchy=3",
		"callHierarchy/outgoingCalls=3",
		"shutdown=1",
		"exit=1",
	} {
		if !strings.Contains(logText, want) {
			t.Fatalf("mock log %q does not contain %q", logText, want)
		}
	}
}

func rustEdgeTypes(edges []*irv1.Edge) map[irv1.EdgeType]bool {
	edgeTypes := map[irv1.EdgeType]bool{}
	for _, edge := range edges {
		if edge == nil {
			continue
		}
		edgeTypes[edge.Type] = true
	}
	return edgeTypes
}

func TestWalkRustFilesSkipsGeneratedDirs(t *testing.T) {
	rootDir := t.TempDir()
	keep := filepath.Join(rootDir, "src", "main.rs")
	skipFiles := []string{
		filepath.Join(rootDir, "target", "debug", "build.rs"),
		filepath.Join(rootDir, ".git", "hidden.rs"),
		filepath.Join(rootDir, ".cargo", "registry", "cached.rs"),
		filepath.Join(rootDir, ".idea", "scratch.rs"),
		filepath.Join(rootDir, ".vscode", "scratch.rs"),
		filepath.Join(rootDir, "node_modules", "hidden.rs"),
	}
	for _, path := range append([]string{keep}, skipFiles...) {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatalf("mkdir %s: %v", path, err)
		}
		if err := os.WriteFile(path, []byte("fn main() {}\n"), 0o600); err != nil {
			t.Fatalf("write %s: %v", path, err)
		}
	}
	if err := os.WriteFile(filepath.Join(rootDir, "README.md"), []byte("nope"), 0o600); err != nil {
		t.Fatalf("write README: %v", err)
	}

	files, err := walkRustFiles(rootDir)
	if err != nil {
		t.Fatalf("walkRustFiles() error = %v", err)
	}
	if len(files) != 1 {
		t.Fatalf("len(files) = %d, want 1: %v", len(files), files)
	}
	want, err := filepath.Abs(keep)
	if err != nil {
		t.Fatalf("abs keep: %v", err)
	}
	if files[0] != want {
		t.Fatalf("files[0] = %q, want %q", files[0], want)
	}
}

func writeMockLSPCommand(t *testing.T) (string, string) {
	t.Helper()
	dir := t.TempDir()
	server := filepath.Join(dir, "mock_lsp.go")
	if err := os.WriteFile(server, []byte(mockLSPServerSource), 0o600); err != nil {
		t.Fatalf("write mock server: %v", err)
	}
	logPath := filepath.Join(dir, "mock_lsp.log")
	script := filepath.Join(dir, "mock-lsp")
	goCmd, err := exec.LookPath("go")
	if err != nil {
		t.Fatalf("find Go for mock LSP: %v", err)
	}
	content := fmt.Sprintf("#!/bin/sh\nMOCK_LSP_LOG=%q exec %q run %q \"$@\"\n", logPath, goCmd, server)
	if err := os.WriteFile(script, []byte(content), 0o700); err != nil {
		t.Fatalf("write mock command: %v", err)
	}
	return script, logPath
}

const mockLSPServerSource = `package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"sort"
	"strconv"
	"strings"
)

type message struct {
	JSONRPC string          ` + "`json:\"jsonrpc\"`" + `
	ID      any             ` + "`json:\"id,omitempty\"`" + `
	Method  string          ` + "`json:\"method,omitempty\"`" + `
	Params  json.RawMessage ` + "`json:\"params,omitempty\"`" + `
	Result  any             ` + "`json:\"result,omitempty\"`" + `
}

func main() {
	methodCounts := map[string]int{}
	defer func() {
		logPath := os.Getenv("MOCK_LSP_LOG")
		if logPath == "" {
			return
		}
		methods := make([]string, 0, len(methodCounts))
		for method := range methodCounts {
			methods = append(methods, method)
		}
		sort.Strings(methods)
		var b strings.Builder
		for _, method := range methods {
			fmt.Fprintf(&b, "%s=%d\n", method, methodCounts[method])
		}
		_ = os.WriteFile(logPath, []byte(b.String()), 0o600)
	}()

	r := bufio.NewReader(os.Stdin)
	for {
		msg, err := readMessage(r)
		if err != nil {
			if err == io.EOF {
				return
			}
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		if msg.Method != "" {
			methodCounts[msg.Method]++
		}
		switch msg.Method {
		case "initialize":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"capabilities": map[string]any{}}})
			writeMessage(message{JSONRPC: "2.0", Method: "$/progress", Params: mustRaw(map[string]any{"token": "rustAnalyzer/Indexing", "value": map[string]any{"kind": "end"}})})
		case "initialized":
		case "textDocument/didOpen":
		case "textDocument/documentSymbol":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: sampleDocumentSymbols()})
		case "textDocument/prepareCallHierarchy":
			uri := uriFromTextDocumentParams(msg.Params)
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: []map[string]any{
				callHierarchyItem("caller", 12, uri, 4, 0),
			}})
		case "callHierarchy/outgoingCalls":
			uri := uriFromCallHierarchyParams(msg.Params)
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: []map[string]any{
				{
					"to":         callHierarchyItem("make_user", 12, uri, 23, 0),
					"fromRanges": []map[string]any{lspRange(4, 4, 4, 14)},
				},
				{
					"to":         callHierarchyItem("println!", 12, "rust-analyzer://stdlib/macros.rs", 0, 0),
					"fromRanges": []map[string]any{lspRange(5, 4, 5, 14)},
				},
			}})
		case "shutdown":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: nil})
		case "exit":
			return
		default:
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{}})
		}
	}
}

func sampleDocumentSymbols() []map[string]any {
	return []map[string]any{
		{
			"name": "models",
			"kind": 2,
			"range": lspRange(0, 0, 12, 1),
			"selectionRange": lspRange(0, 8, 0, 14),
			"children": []map[string]any{
				{
					"name": "User",
					"kind": 23,
					"detail": "struct User<T: Clone>",
					"range": lspRange(1, 0, 6, 1),
					"selectionRange": lspRange(1, 11, 1, 15),
					"children": []map[string]any{
						{"name": "T", "kind": 26, "range": lspRange(1, 16, 1, 17), "selectionRange": lspRange(1, 16, 1, 17)},
						{"name": "name", "kind": 8, "detail": ": String", "range": lspRange(2, 4, 2, 16), "selectionRange": lspRange(2, 4, 2, 8)},
						{"name": "age", "kind": 8, "detail": ": u64", "range": lspRange(3, 4, 3, 12), "selectionRange": lspRange(3, 4, 3, 7)},
						{"name": "display", "kind": 6, "detail": "fn(&self, other: &Self) -> String", "range": lspRange(4, 4, 5, 5), "selectionRange": lspRange(4, 7, 4, 14)},
					},
				},
				{
					"name": "Role",
					"kind": 10,
					"range": lspRange(7, 0, 10, 1),
					"selectionRange": lspRange(7, 9, 7, 13),
					"children": []map[string]any{
						{"name": "Admin", "kind": 22, "range": lspRange(8, 4, 8, 9), "selectionRange": lspRange(8, 4, 8, 9)},
					},
				},
				{"name": "MAX_USERS", "kind": 14, "range": lspRange(11, 0, 11, 27), "selectionRange": lspRange(11, 10, 11, 19)},
			},
		},
		{
			"name": "BaseGreeter",
			"kind": 11,
			"range": lspRange(13, 0, 13, 22),
			"selectionRange": lspRange(13, 10, 13, 21),
		},
		{
			"name": "Greeter",
			"kind": 11,
			"detail": "trait Greeter<T: BaseGreeter>",
			"range": lspRange(14, 0, 17, 1),
			"selectionRange": lspRange(14, 10, 14, 17),
			"children": []map[string]any{
				{"name": "T", "kind": 26, "range": lspRange(14, 18, 14, 19), "selectionRange": lspRange(14, 18, 14, 19)},
				{"name": "greet", "kind": 6, "detail": "fn(&self) -> String", "range": lspRange(15, 4, 15, 42), "selectionRange": lspRange(15, 7, 15, 12)},
			},
		},
		{
			"name": "FallbackTrait",
			"kind": 5,
			"range": lspRange(19, 0, 21, 1),
			"selectionRange": lspRange(19, 10, 19, 23),
		},
		{
			"name": "make_user",
			"kind": 12,
			"detail": "pub async fn make_user<T: Clone>(name: &str, age: u32) -> User<T> where T: Clone",
			"range": lspRange(23, 0, 27, 1),
			"selectionRange": lspRange(23, 7, 23, 16),
			"children": []map[string]any{
				{"name": "T", "kind": 26, "range": lspRange(23, 17, 23, 18), "selectionRange": lspRange(23, 17, 23, 18)},
				{"name": "name", "kind": 13, "range": lspRange(24, 8, 24, 12), "selectionRange": lspRange(24, 8, 24, 12)},
			},
		},
		{
			"name": "GLOBAL_COUNT",
			"kind": 13,
			"range": lspRange(29, 0, 29, 28),
			"selectionRange": lspRange(29, 11, 29, 23),
		},
	}
}

func lspRange(startLine, startCharacter, endLine, endCharacter int) map[string]any {
	return map[string]any{
		"start": map[string]any{"line": startLine, "character": startCharacter},
		"end": map[string]any{"line": endLine, "character": endCharacter},
	}
}

func callHierarchyItem(name string, kind int, uri string, line, character int) map[string]any {
	return map[string]any{
		"name":           name,
		"kind":           kind,
		"uri":            uri,
		"range":          lspRange(line, character, line, character+len(name)),
		"selectionRange": lspRange(line, character, line, character+len(name)),
	}
}

func uriFromTextDocumentParams(raw json.RawMessage) string {
	var params struct {
		TextDocument struct {
			URI string ` + "`json:\"uri\"`" + `
		} ` + "`json:\"textDocument\"`" + `
	}
	_ = json.Unmarshal(raw, &params)
	return params.TextDocument.URI
}

func uriFromCallHierarchyParams(raw json.RawMessage) string {
	var params struct {
		Item struct {
			URI string ` + "`json:\"uri\"`" + `
		} ` + "`json:\"item\"`" + `
	}
	_ = json.Unmarshal(raw, &params)
	return params.Item.URI
}

func readMessage(r *bufio.Reader) (*message, error) {
	contentLen := -1
	for {
		line, err := r.ReadString('\n')
		if err != nil {
			return nil, err
		}
		line = strings.TrimRight(line, "\r\n")
		if line == "" {
			break
		}
		name, value, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		if strings.EqualFold(strings.TrimSpace(name), "Content-Length") {
			n, err := strconv.Atoi(strings.TrimSpace(value))
			if err != nil {
				return nil, err
			}
			contentLen = n
		}
	}
	if contentLen < 0 {
		return nil, fmt.Errorf("missing content length")
	}
	body := make([]byte, contentLen)
	if _, err := io.ReadFull(r, body); err != nil {
		return nil, err
	}
	var msg message
	if err := json.Unmarshal(body, &msg); err != nil {
		return nil, err
	}
	return &msg, nil
}

func writeMessage(msg message) {
	body, err := json.Marshal(msg)
	if err != nil {
		panic(err)
	}
	fmt.Fprintf(os.Stdout, "Content-Length: %d\r\n\r\n%s", len(body), body)
}

func mustRaw(v any) json.RawMessage {
	body, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	return body
}
`
