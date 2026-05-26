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
	if err := os.WriteFile(filepath.Join(javaDir, "UserService.java"), []byte("package com.example;\nclass UserService {}\n"), 0o600); err != nil {
		t.Fatalf("write java file: %v", err)
	}

	oldDelay := workspaceReadyDelay
	workspaceReadyDelay = 0
	defer func() { workspaceReadyDelay = oldDelay }()

	analyzer := New(cfg)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	result, err := analyzer.Analyze(ctx, rootDir)
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if result.Language != "java" {
		t.Fatalf("Language = %q, want java", result.Language)
	}
	if len(result.Nodes) != 6 {
		t.Fatalf("len(Nodes) = %d, want 6", len(result.Nodes))
	}
	wantCounts := map[string]int64{
		"PACKAGE":   1,
		"FILE":      1,
		"CLASS":     1,
		"FIELD":     1,
		"METHOD":    1,
		"PARAMETER": 1,
	}
	for nodeType, want := range wantCounts {
		if got := result.Metrics.NodesByType[nodeType]; got != want {
			t.Fatalf("NodesByType[%s] = %d, want %d", nodeType, got, want)
		}
	}
	if result.Metrics.TotalNodes != int64(len(result.Nodes)) {
		t.Fatalf("TotalNodes = %d, want %d", result.Metrics.TotalNodes, len(result.Nodes))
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
		case "initialized":
		case "textDocument/didOpen":
		case "textDocument/documentSymbol":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: sampleDocumentSymbols()})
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

func sampleDocumentSymbols() []map[string]any {
	return []map[string]any{
		{
			"name": "UserService",
			"kind": 5,
			"range": lspRange(0, 0, 8, 1),
			"selectionRange": lspRange(0, 6, 0, 17),
			"children": []map[string]any{
				{
					"name": "prefix",
					"kind": 8,
					"range": lspRange(1, 2, 1, 22),
					"selectionRange": lspRange(1, 15, 1, 21),
				},
				{
					"name": "greet",
					"kind": 6,
					"range": lspRange(3, 2, 5, 3),
					"selectionRange": lspRange(3, 16, 3, 21),
					"children": []map[string]any{
						{
							"name": "name",
							"kind": 13,
							"range": lspRange(3, 29, 3, 33),
							"selectionRange": lspRange(3, 29, 3, 33),
						},
					},
				},
			},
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
