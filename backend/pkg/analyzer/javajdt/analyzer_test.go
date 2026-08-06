package javajdt

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestResolveLauncherJar(t *testing.T) {
	home := t.TempDir()
	plugins := filepath.Join(home, "plugins")
	if err := os.MkdirAll(plugins, 0o755); err != nil {
		t.Fatalf("mkdir plugins: %v", err)
	}
	want := filepath.Join(plugins, "org.eclipse.equinox.launcher_1.2.3.jar")
	if err := os.WriteFile(want, []byte("jar"), 0o600); err != nil {
		t.Fatalf("write launcher: %v", err)
	}

	got, err := resolveLauncherJar(home)
	if err != nil {
		t.Fatalf("resolveLauncherJar() error = %v", err)
	}
	if got != want {
		t.Fatalf("resolveLauncherJar() = %q, want %q", got, want)
	}
}

func TestResolveConfigDirFor(t *testing.T) {
	home := "/opt/jdt.ls"
	tests := []struct {
		name   string
		goos   string
		goarch string
		want   string
	}{
		{"linux amd64", "linux", "amd64", filepath.Join(home, "config_linux")},
		{"linux arm64", "linux", "arm64", filepath.Join(home, "config_linux_arm")},
		{"darwin amd64", "darwin", "amd64", filepath.Join(home, "config_mac")},
		{"darwin arm64", "darwin", "arm64", filepath.Join(home, "config_mac_arm")},
		{"fallback", "freebsd", "amd64", filepath.Join(home, "config_linux")},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := resolveConfigDirFor(home, tt.goos, tt.goarch); got != tt.want {
				t.Fatalf("resolveConfigDirFor() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestBuildJdtCommand(t *testing.T) {
	home := t.TempDir()
	plugins := filepath.Join(home, "plugins")
	if err := os.MkdirAll(plugins, 0o755); err != nil {
		t.Fatalf("mkdir plugins: %v", err)
	}
	launcher := filepath.Join(plugins, "org.eclipse.equinox.launcher_1.2.3.jar")
	if err := os.WriteFile(launcher, []byte("jar"), 0o600); err != nil {
		t.Fatalf("write launcher: %v", err)
	}

	cmd, args, err := buildJdtCommand(JdtConfig{
		JdtLsHome: home,
		JavaCmd:   "mock-java",
		Workspace: "/tmp/workspace",
		HeapMax:   "768m",
	})
	if err != nil {
		t.Fatalf("buildJdtCommand() error = %v", err)
	}
	if cmd != "mock-java" {
		t.Fatalf("cmd = %q, want mock-java", cmd)
	}
	joined := strings.Join(args, " ")
	for _, want := range []string{
		"-Declipse.application=org.eclipse.jdt.ls.core.id1",
		"-Declipse.product=org.eclipse.jdt.ls.core.product",
		"-Dosgi.bundles.defaultStartLevel=4",
		"-Dlog.level=ALL",
		"-Xmx768m",
		"-jar " + launcher,
		"-data /tmp/workspace",
	} {
		if !strings.Contains(joined, want) {
			t.Fatalf("args %q do not contain %q", joined, want)
		}
	}
}

func TestAnalyzeDocumentSymbolsWithMockLSP(t *testing.T) {
	home := t.TempDir()
	plugins := filepath.Join(home, "plugins")
	if err := os.MkdirAll(plugins, 0o755); err != nil {
		t.Fatalf("mkdir plugins: %v", err)
	}
	if err := os.WriteFile(filepath.Join(plugins, "org.eclipse.equinox.launcher_1.2.3.jar"), []byte("jar"), 0o600); err != nil {
		t.Fatalf("write launcher: %v", err)
	}

	mockCmd := writeMockLSPCommand(t)
	cfg := JdtConfig{
		JdtLsHome: home,
		JavaCmd:   mockCmd,
		Workspace: t.TempDir(),
	}

	rootDir := t.TempDir()
	javaDir := filepath.Join(rootDir, "com", "example")
	if err := os.MkdirAll(javaDir, 0o755); err != nil {
		t.Fatalf("mkdir java dir: %v", err)
	}
	source := `package com.example;

import java.util.List;
import static java.lang.Math.PI;
import java.util.*;

interface Repository {}
interface Logger {}
class BaseService {}
class UserService {}
`
	if err := os.WriteFile(filepath.Join(javaDir, "UserService.java"), []byte(source), 0o600); err != nil {
		t.Fatalf("write java file: %v", err)
	}

	analyzer := New(cfg)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	startedAt := time.Now()
	result, err := analyzer.Analyze(ctx, rootDir)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if elapsed := time.Since(startedAt); elapsed >= 2*time.Second {
		t.Fatalf("Analyze() took %v, want < 2s with mock language/status Ready", elapsed)
	}
	if result.Language != "java" {
		t.Fatalf("Language = %q, want java", result.Language)
	}
	if len(result.Nodes) != 21 {
		t.Fatalf("len(Nodes) = %d, want 21", len(result.Nodes))
	}
	wantCounts := map[string]int64{
		"PACKAGE":    1,
		"FILE":       1,
		"CLASS":      3,
		"INTERFACE":  2,
		"FIELD":      1,
		"METHOD":     7,
		"PARAMETER":  5,
		"TYPE_PARAM": 1,
	}
	for nodeType, want := range wantCounts {
		if got := result.Metrics.NodesByType[nodeType]; got != want {
			t.Fatalf("NodesByType[%s] = %d, want %d", nodeType, got, want)
		}
	}
	if result.Metrics.TotalNodes != int64(len(result.Nodes)) {
		t.Fatalf("TotalNodes = %d, want %d", result.Metrics.TotalNodes, len(result.Nodes))
	}
	if len(result.Edges) < 10 {
		t.Fatalf("len(Edges) = %d, want >= 10", len(result.Edges))
	}
	wantEdgeCounts := map[string]int64{
		"CONTAINS":      2,
		"DEFINES":       8,
		"DECLARES":      4,
		"IMPORTS":       3,
		"IMPLEMENTS":    3,
		"EXTENDS":       5,
		"TYPE_PARAM_OF": 1,
		"ACCEPTS":       5,
		"RETURNS":       3,
		"FIELD_OF_TYPE": 1,
		"PANICS_WITH":   1,
		"CONSTRAINS":    1,
		"CALLS":         2,
	}
	for edgeType, want := range wantEdgeCounts {
		if got := result.Metrics.EdgesByType[edgeType]; got != want {
			t.Fatalf("EdgesByType[%s] = %d, want %d", edgeType, got, want)
		}
	}
	for i, edge := range result.Edges {
		switch edge.Properties["provenance"] {
		case "static", "heuristic_java_generic_bound", "heuristic_java_cast_regex", "heuristic_java_type_ref_fallback",
			"heuristic_java_new_expr", "heuristic_java_thread_launch", "heuristic_java_data_flow_regex",
			"heuristic_java_lambda_capture":
		default:
			t.Fatalf("edge[%d] provenance = %q: %#v", i, edge.Properties["provenance"], edge)
		}
	}
	if result.Metrics.TotalEdges != int64(len(result.Edges)) {
		t.Fatalf("TotalEdges = %d, want %d", result.Metrics.TotalEdges, len(result.Edges))
	}
}

func TestAnalyzeCancellation(t *testing.T) {
	home := t.TempDir()
	plugins := filepath.Join(home, "plugins")
	if err := os.MkdirAll(plugins, 0o755); err != nil {
		t.Fatalf("mkdir plugins: %v", err)
	}
	if err := os.WriteFile(filepath.Join(plugins, "org.eclipse.equinox.launcher_1.2.3.jar"), []byte("jar"), 0o600); err != nil {
		t.Fatalf("write launcher: %v", err)
	}

	rootDir := t.TempDir()
	if err := os.WriteFile(filepath.Join(rootDir, "Sample.java"), []byte("class Sample {}\n"), 0o600); err != nil {
		t.Fatalf("write java file: %v", err)
	}

	mockCmd := writeMockLSPCommand(t)
	analyzer := New(JdtConfig{
		JdtLsHome: home,
		JavaCmd:   mockCmd,
		Workspace: t.TempDir(),
	})

	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	if _, err := analyzer.Analyze(ctx, rootDir); !errors.Is(err, context.Canceled) {
		t.Fatalf("Analyze() error = %v, want context.Canceled", err)
	}
}

func TestWalkJavaFilesSkipsGeneratedDirs(t *testing.T) {
	rootDir := t.TempDir()
	keep := filepath.Join(rootDir, "src", "main", "java", "Sample.java")
	skipFiles := []string{
		filepath.Join(rootDir, "target", "Generated.java"),
		filepath.Join(rootDir, "build", "Generated.java"),
		filepath.Join(rootDir, ".git", "Hidden.java"),
		filepath.Join(rootDir, "node_modules", "Hidden.java"),
		filepath.Join(rootDir, ".idea", "Hidden.java"),
		filepath.Join(rootDir, ".gradle", "Hidden.java"),
	}
	for _, path := range append([]string{keep}, skipFiles...) {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatalf("mkdir %s: %v", path, err)
		}
		if err := os.WriteFile(path, []byte("class Sample {}\n"), 0o600); err != nil {
			t.Fatalf("write %s: %v", path, err)
		}
	}
	if err := os.WriteFile(filepath.Join(rootDir, "README.md"), []byte("nope"), 0o600); err != nil {
		t.Fatalf("write README: %v", err)
	}

	files, err := walkJavaFiles(rootDir)
	if err != nil {
		t.Fatalf("walkJavaFiles() error = %v", err)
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

func writeMockLSPCommand(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	server := filepath.Join(dir, "mock_lsp.go")
	if err := os.WriteFile(server, []byte(mockLSPServerSource), 0o600); err != nil {
		t.Fatalf("write mock server: %v", err)
	}
	script := filepath.Join(dir, "mock-lsp")
	content := "#!/bin/sh\nexec go run " + server + " \"$@\"\n"
	if err := os.WriteFile(script, []byte(content), 0o700); err != nil {
		t.Fatalf("write mock command: %v", err)
	}
	return script
}

const mockLSPServerSource = `package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"os"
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
		switch msg.Method {
		case "initialize":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"capabilities": map[string]any{}}})
			writeMessage(message{JSONRPC: "2.0", Method: "language/status", Params: mustRaw(map[string]any{"type": "Ready", "message": "workspace ready"})})
		case "initialized":
		case "textDocument/didOpen":
		case "textDocument/documentSymbol":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: sampleDocumentSymbols()})
		case "textDocument/prepareTypeHierarchy":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: sampleTypeHierarchyPrepare()})
		case "textDocument/typeHierarchy/supertypes":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: sampleSupertypes()})
		case "textDocument/prepareCallHierarchy":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: sampleCallHierarchyPrepare(msg.Params)})
		case "callHierarchy/outgoingCalls":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: sampleOutgoingCalls()})
		case "shutdown":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: nil})
		case "exit":
			return
		default:
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{}})
		}
	}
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

func sampleDocumentSymbols() []map[string]any {
	return []map[string]any{
		{
			"name": "Repository",
			"kind": 11,
			"range": lspRange(5, 0, 7, 1),
			"selectionRange": lspRange(5, 10, 5, 20),
			"children": []map[string]any{
				{
					"name": "save",
					"kind": 6,
					"detail": "(Object) : Object",
					"range": lspRange(6, 2, 6, 23),
					"selectionRange": lspRange(6, 7, 6, 11),
					"children": []map[string]any{
						{
							"name": "name",
							"kind": 13,
							"range": lspRange(6, 18, 6, 22),
							"selectionRange": lspRange(6, 18, 6, 22),
						},
					},
				},
			},
		},
		{
			"name": "Logger",
			"kind": 11,
			"range": lspRange(9, 0, 11, 1),
			"selectionRange": lspRange(9, 10, 9, 16),
			"children": []map[string]any{
				{
					"name": "log",
					"kind": 6,
					"detail": "(String) : void",
					"range": lspRange(10, 2, 10, 25),
					"selectionRange": lspRange(10, 7, 10, 10),
					"children": []map[string]any{
						{
							"name": "message",
							"kind": 13,
							"range": lspRange(10, 17, 10, 24),
							"selectionRange": lspRange(10, 17, 10, 24),
						},
					},
				},
			},
		},
		{
			"name": "BaseService",
			"kind": 5,
			"range": lspRange(13, 0, 16, 1),
			"selectionRange": lspRange(13, 6, 13, 17),
			"children": []map[string]any{
				{
					"name": "base",
					"kind": 6,
					"detail": "() : void",
					"range": lspRange(14, 2, 15, 3),
					"selectionRange": lspRange(14, 7, 14, 11),
				},
			},
		},
		{
			"name": "UserService",
			"kind": 5,
			"detail": "<T extends Comparable<T>>",
			"range": lspRange(18, 0, 32, 1),
			"selectionRange": lspRange(18, 6, 18, 17),
			"children": []map[string]any{
				{
					"name": "T",
					"kind": 26,
					"range": lspRange(18, 18, 18, 19),
					"selectionRange": lspRange(18, 18, 18, 19),
				},
				{
					"name": "prefix",
					"kind": 8,
					"detail": " : Logger",
					"range": lspRange(19, 2, 19, 22),
					"selectionRange": lspRange(19, 15, 19, 21),
				},
				{
					"name": "UserService",
					"kind": 9,
					"detail": "(Logger)",
					"range": lspRange(21, 2, 23, 3),
					"selectionRange": lspRange(21, 9, 21, 20),
					"children": []map[string]any{
						{
							"name": "prefix",
							"kind": 13,
							"range": lspRange(21, 28, 21, 34),
							"selectionRange": lspRange(21, 28, 21, 34),
						},
					},
				},
				{
					"name": "greet",
					"kind": 6,
					"detail": "(String) : String",
					"range": lspRange(25, 2, 27, 3),
					"selectionRange": lspRange(25, 16, 25, 21),
					"children": []map[string]any{
						{
							"name": "name",
							"kind": 13,
							"range": lspRange(25, 29, 25, 33),
							"selectionRange": lspRange(25, 29, 25, 33),
						},
					},
				},
				{
					"name": "save",
					"kind": 6,
					"detail": "(T) : T throws RuntimeException",
					"range": lspRange(29, 2, 31, 3),
					"selectionRange": lspRange(29, 14, 29, 18),
					"children": []map[string]any{
						{
							"name": "entity",
							"kind": 13,
							"range": lspRange(29, 26, 29, 30),
							"selectionRange": lspRange(29, 26, 29, 30),
						},
					},
				},
				{
					"name": "Helper",
					"kind": 5,
					"range": lspRange(33, 2, 37, 3),
					"selectionRange": lspRange(33, 8, 33, 14),
					"children": []map[string]any{
						{
							"name": "help",
							"kind": 6,
							"detail": "() : void",
							"range": lspRange(34, 4, 36, 5),
							"selectionRange": lspRange(34, 9, 34, 13),
						},
					},
				},
			},
		},
	}
}

func sampleTypeHierarchyPrepare() []map[string]any {
	return []map[string]any{
		{
			"name": "UserService",
			"kind": 5,
			"uri": "file:///workspace/com/example/UserService.java",
			"range": lspRange(18, 0, 32, 1),
			"selectionRange": lspRange(18, 6, 18, 17),
			"detail": "com.example",
		},
	}
}

func sampleSupertypes() []map[string]any {
	return []map[string]any{
		{
			"name": "Repository",
			"kind": 11,
			"uri": "file:///workspace/com/example/Repository.java",
			"range": lspRange(5, 0, 7, 1),
			"selectionRange": lspRange(5, 10, 5, 20),
			"detail": "com.example",
		},
		{
			"name": "BaseService",
			"kind": 5,
			"uri": "file:///workspace/com/example/BaseService.java",
			"range": lspRange(13, 0, 16, 1),
			"selectionRange": lspRange(13, 6, 13, 17),
			"detail": "com.example",
		},
	}
}

func sampleCallHierarchyPrepare(raw json.RawMessage) []map[string]any {
	var params map[string]any
	_ = json.Unmarshal(raw, &params)
	position, _ := params["position"].(map[string]any)
	line, _ := position["line"].(float64)
	if int(line) != 25 {
		return []map[string]any{}
	}
	return []map[string]any{
		{
			"name": "greet",
			"kind": 6,
			"uri": "file:///workspace/com/example/UserService.java",
			"range": lspRange(25, 2, 27, 3),
			"selectionRange": lspRange(25, 16, 25, 21),
			"detail": "com.example.UserService.greet(String) : String",
		},
	}
}

func sampleOutgoingCalls() []map[string]any {
	return []map[string]any{
		{
			"to": map[string]any{
				"name": "log",
				"kind": 6,
				"uri": "file:///workspace/com/example/UserService.java",
				"range": lspRange(10, 2, 10, 25),
				"selectionRange": lspRange(10, 7, 10, 10),
				"detail": "com.example.Logger.log(String) : void",
			},
			"fromRanges": []map[string]any{lspRange(26, 4, 26, 20)},
		},
		{
			"to": map[string]any{
				"name": "currentTimeMillis",
				"kind": 6,
				"uri": "jdt://contents/java.base/java/lang/System.class",
				"range": lspRange(0, 0, 0, 0),
				"selectionRange": lspRange(0, 0, 0, 0),
				"detail": "java.lang.System.currentTimeMillis() : long",
			},
			"fromRanges": []map[string]any{lspRange(26, 4, 26, 20)},
		},
	}
}

func lspRange(startLine, startCharacter, endLine, endCharacter int) map[string]any {
	return map[string]any{
		"start": map[string]any{"line": startLine, "character": startCharacter},
		"end": map[string]any{"line": endLine, "character": endCharacter},
	}
}
`
