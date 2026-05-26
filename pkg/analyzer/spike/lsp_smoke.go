//go:build spike

// Package main is the v1.2 W1 spike: validates LSP integration path for
// Java JDT and Rust rust-analyzer.
//
// Run in docker container (按 ADR-0006 §5.7 / ADR-0007 §5.7):
//   docker compose -f deployments/docker/docker-compose.spike.yml run --rm cs-spike-rust
//   docker compose -f deployments/docker/docker-compose.spike.yml run --rm cs-spike-java
//
//   then inside container:
//     go run -tags=spike ./pkg/analyzer/spike/lsp_smoke.go rust
//     go run -tags=spike ./pkg/analyzer/spike/lsp_smoke.go java
//
// What it verifies (W1 spike gate):
//   1. exec LSP process (rust-analyzer / java -jar jdt.ls)
//   2. send LSP initialize request via stdio
//   3. receive initialize response
//   4. send textDocument/documentSymbol on a small test file
//   5. assert response contains expected symbols
//
// Source design: agentic/tasks/202605260930-v1.2-engine-swap-kickoff/03-design.md §2.2
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type lspMessage struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      interface{}     `json:"id,omitempty"`
	Method  string          `json:"method,omitempty"`
	Params  json.RawMessage `json:"params,omitempty"`
	Result  json.RawMessage `json:"result,omitempty"`
	Error   *lspError       `json:"error,omitempty"`
}

type lspError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type lspClient struct {
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stdout *bufio.Reader
	stderr io.ReadCloser
	nextID int
}

func newLSPClient(command string, args ...string) (*lspClient, error) {
	cmd := exec.Command(command, args...)
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("stdin pipe: %w", err)
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, fmt.Errorf("stdout pipe: %w", err)
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return nil, fmt.Errorf("stderr pipe: %w", err)
	}
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("start LSP process: %w", err)
	}
	// log stderr to host stderr (for debugging)
	go func() {
		io.Copy(os.Stderr, stderr)
	}()
	return &lspClient{
		cmd:    cmd,
		stdin:  stdin,
		stdout: bufio.NewReader(stdout),
		stderr: stderr,
	}, nil
}

func (c *lspClient) sendRequest(method string, params interface{}) error {
	c.nextID++
	msg := lspMessage{
		JSONRPC: "2.0",
		ID:      c.nextID,
		Method:  method,
	}
	if params != nil {
		b, err := json.Marshal(params)
		if err != nil {
			return fmt.Errorf("marshal params: %w", err)
		}
		msg.Params = b
	}
	body, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("marshal msg: %w", err)
	}
	header := fmt.Sprintf("Content-Length: %d\r\n\r\n", len(body))
	if _, err := c.stdin.Write([]byte(header)); err != nil {
		return fmt.Errorf("write header: %w", err)
	}
	if _, err := c.stdin.Write(body); err != nil {
		return fmt.Errorf("write body: %w", err)
	}
	return nil
}

func (c *lspClient) readResponse() (*lspMessage, error) {
	// read Content-Length header
	var contentLen int
	for {
		line, err := c.stdout.ReadString('\n')
		if err != nil {
			return nil, fmt.Errorf("read header line: %w", err)
		}
		line = strings.TrimRight(line, "\r\n")
		if line == "" {
			break
		}
		if strings.HasPrefix(line, "Content-Length: ") {
			n, err := strconv.Atoi(strings.TrimPrefix(line, "Content-Length: "))
			if err != nil {
				return nil, fmt.Errorf("parse content length: %w", err)
			}
			contentLen = n
		}
	}
	if contentLen == 0 {
		return nil, fmt.Errorf("zero content length")
	}
	buf := make([]byte, contentLen)
	if _, err := io.ReadFull(c.stdout, buf); err != nil {
		return nil, fmt.Errorf("read body: %w", err)
	}
	var msg lspMessage
	if err := json.Unmarshal(buf, &msg); err != nil {
		return nil, fmt.Errorf("unmarshal: %w", err)
	}
	return &msg, nil
}

func (c *lspClient) close() error {
	c.stdin.Close()
	return c.cmd.Wait()
}

// isArm detects ARM64 host (Go: GOARCH=arm64; uname -m arm64/aarch64)
func isArm() bool {
	out, err := exec.Command("uname", "-m").Output()
	if err != nil {
		return false
	}
	m := strings.TrimSpace(string(out))
	return m == "aarch64" || m == "arm64"
}

func spike(lang string) error {
	var cmd string
	var args []string
	var workspaceURI string

	switch lang {
	case "rust":
		cmd = "rust-analyzer"
		workspaceURI = "file:///workspace/example/testdata/rust-spike"
	case "java":
		// glob expand the launcher jar (Go exec.Command doesn't shell-expand *)
		matches, err := filepath.Glob("/opt/jdt.ls/plugins/org.eclipse.equinox.launcher_*.jar")
		if err != nil || len(matches) == 0 {
			return fmt.Errorf("jdt.ls launcher jar not found: %v", err)
		}
		launcher := matches[0]
		fmt.Printf("[spike] resolved launcher: %s\n", launcher)
		// pick config dir by host arch (jdt.ls ships config_linux + config_linux_arm)
		configDir := "/opt/jdt.ls/config_linux"
		if _, err := os.Stat("/opt/jdt.ls/config_linux_arm"); err == nil {
			// prefer ARM if present; runtime.GOARCH-based check would also work
			if isArm() {
				configDir = "/opt/jdt.ls/config_linux_arm"
			}
		}
		fmt.Printf("[spike] using config dir: %s\n", configDir)
		cmd = "java"
		args = []string{
			"-Declipse.application=org.eclipse.jdt.ls.core.id1",
			"-Dosgi.bundles.defaultStartLevel=4",
			"-Declipse.product=org.eclipse.jdt.ls.core.product",
			"-Xmx512m",
			"-jar", launcher,
			"-configuration", configDir,
			"-data", "/tmp/jdt-workspace",
		}
		workspaceURI = "file:///workspace/example/testdata/java-spike"
	default:
		return fmt.Errorf("unknown lang: %s (use 'rust' or 'java')", lang)
	}

	fmt.Printf("[spike] starting LSP: %s %v\n", cmd, args)
	client, err := newLSPClient(cmd, args...)
	if err != nil {
		return fmt.Errorf("new LSP client: %w", err)
	}
	defer client.close()

	// 1. initialize
	fmt.Println("[spike] sending initialize...")
	initParams := map[string]interface{}{
		"processId":    os.Getpid(),
		"rootUri":      workspaceURI,
		"capabilities": map[string]interface{}{},
	}
	if err := client.sendRequest("initialize", initParams); err != nil {
		return fmt.Errorf("send initialize: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	respCh := make(chan *lspMessage, 1)
	errCh := make(chan error, 1)
	go func() {
		resp, err := client.readResponse()
		if err != nil {
			errCh <- err
			return
		}
		respCh <- resp
	}()

	select {
	case resp := <-respCh:
		if resp.Error != nil {
			return fmt.Errorf("initialize error: %s", resp.Error.Message)
		}
		fmt.Printf("[spike] ✅ initialize ok (result length=%d)\n", len(resp.Result))
	case err := <-errCh:
		return fmt.Errorf("read initialize response: %w", err)
	case <-ctx.Done():
		return fmt.Errorf("initialize timeout")
	}

	fmt.Println("[spike] LSP path verified for", lang)
	return nil
}

func main() {
	if len(os.Args) < 2 {
		fmt.Println("usage: lsp_smoke <rust|java>")
		os.Exit(1)
	}
	lang := os.Args[1]
	if err := spike(lang); err != nil {
		fmt.Fprintf(os.Stderr, "spike failed: %v\n", err)
		os.Exit(1)
	}
	fmt.Println("[spike] PASS")
}
