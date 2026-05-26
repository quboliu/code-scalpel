package javajdt

import (
	"context"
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

func TestAnalyzeStub(t *testing.T) {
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

	analyzer := New(cfg)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	result, err := analyzer.Analyze(ctx, t.TempDir())
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if result.Language != "java" {
		t.Fatalf("Language = %q, want java", result.Language)
	}
	if len(result.Nodes) != 0 || len(result.Edges) != 0 {
		t.Fatalf("stub result len = nodes %d edges %d, want empty", len(result.Nodes), len(result.Edges))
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
`
