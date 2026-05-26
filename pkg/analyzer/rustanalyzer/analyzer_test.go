package rustanalyzer

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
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

func TestAnalyzeStub(t *testing.T) {
	analyzer := New(RaConfig{RaCmd: writeMockLSPCommand(t)})
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	result, err := analyzer.Analyze(ctx, t.TempDir())
	if err != nil {
		t.Fatalf("Analyze() error = %v", err)
	}
	if result.Language != "rust" {
		t.Fatalf("Language = %q, want rust", result.Language)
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
