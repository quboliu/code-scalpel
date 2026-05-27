package lsp

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"testing"
)

func newMockLSPServer(t *testing.T) (string, []string) {
	t.Helper()
	dir := t.TempDir()
	src := filepath.Join(dir, "mock_lsp.go")
	if err := os.WriteFile(src, []byte(mockLSPServerSource), 0o600); err != nil {
		t.Fatalf("write mock server: %v", err)
	}
	return "go", []string{"run", src}
}

func encodeMockMessage(t *testing.T, msg map[string]any) string {
	t.Helper()
	body, err := json.Marshal(msg)
	if err != nil {
		t.Fatalf("marshal mock message: %v", err)
	}
	return fmt.Sprintf("Content-Length: %d\r\n\r\n%s", len(body), body)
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
	"time"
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
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"capabilities": map[string]any{"hoverProvider": true}}})
		case "initialized":
		case "mock/slow":
			go func() {
				time.Sleep(100 * time.Millisecond)
				writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"name": "slow"}})
			}()
		case "mock/fast":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"name": "fast"}})
		case "workspace/executeCommand":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"ok": true}})
		case "mock/sendNotification":
			writeMessage(message{JSONRPC: "2.0", Method: "language/status", Params: mustRaw(map[string]any{"type": "Ready"})})
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"ok": true}})
		case "shutdown":
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: nil})
		case "exit":
			return
		default:
			writeMessage(message{JSONRPC: "2.0", ID: msg.ID, Result: map[string]any{"method": msg.Method}})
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
`
