package lsp

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"os/exec"
	"sync"
	"sync/atomic"
)

type pendingResponse struct {
	result json.RawMessage
	err    error
}

// ServerNotification is a server-sent JSON-RPC notification.
type ServerNotification struct {
	Method string
	Params json.RawMessage
}

// Client is a minimal stdio JSON-RPC client for LSP servers.
type Client struct {
	cmd    *exec.Cmd
	stdin  io.WriteCloser
	stdout *bufio.Reader
	stderr io.ReadCloser

	nextID atomic.Int64
	closed atomic.Bool

	pending  sync.Map
	writeMu  sync.Mutex
	waitCh   chan error
	readDone chan struct{}
	notifCh  chan ServerNotification
}

// NewClient starts an LSP process and begins reading responses from stdout.
func NewClient(name string, args []string) (*Client, error) {
	cmd := exec.Command(name, args...)

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("stdin pipe: %w", err)
	}
	stdoutPipe, err := cmd.StdoutPipe()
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

	c := &Client{
		cmd:      cmd,
		stdin:    stdin,
		stdout:   bufio.NewReader(stdoutPipe),
		stderr:   stderr,
		waitCh:   make(chan error, 1),
		readDone: make(chan struct{}),
		notifCh:  make(chan ServerNotification, 256),
	}
	go c.readLoop()
	go func() {
		_, _ = io.Copy(io.Discard, stderr)
	}()
	go func() {
		c.waitCh <- cmd.Wait()
		close(c.waitCh)
	}()
	return c, nil
}

// Notifications returns the server-sent notification channel.
// Callers should consume promptly; notifications are dropped when the buffer is full.
func (c *Client) Notifications() <-chan ServerNotification {
	return c.notifCh
}

// Initialize sends initialize and then the initialized notification.
func (c *Client) Initialize(ctx context.Context, rootURI string, capabilities map[string]any) (*InitializeResult, error) {
	if capabilities == nil {
		capabilities = map[string]any{}
	}
	params := map[string]any{
		"processId":    os.Getpid(),
		"rootUri":      rootURI,
		"capabilities": capabilities,
	}
	raw, err := c.Request(ctx, "initialize", params)
	if err != nil {
		return nil, err
	}
	var result InitializeResult
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &result); err != nil {
			return nil, fmt.Errorf("decode initialize result: %w", err)
		}
	}
	if result.Capabilities == nil {
		result.Capabilities = ServerCapabilities{}
	}
	if err := c.Notify("initialized", map[string]any{}); err != nil {
		return nil, err
	}
	return &result, nil
}

// Request sends a JSON-RPC request and waits for the matching response id.
func (c *Client) Request(ctx context.Context, method string, params any) (json.RawMessage, error) {
	if c.closed.Load() {
		return nil, errors.New("lsp client is closed")
	}

	id := c.nextID.Add(1)
	key, _ := idKey(id)
	respCh := make(chan pendingResponse, 1)
	c.pending.Store(key, respCh)
	defer c.pending.Delete(key)

	msg := Message{
		JSONRPC: jsonRPCVersion,
		ID:      id,
		Method:  method,
	}
	if params != nil {
		raw, err := json.Marshal(params)
		if err != nil {
			return nil, fmt.Errorf("marshal request params: %w", err)
		}
		msg.Params = raw
	}
	if err := c.write(msg); err != nil {
		return nil, err
	}

	select {
	case resp := <-respCh:
		return resp.result, resp.err
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

// Notify sends a JSON-RPC notification without waiting for a response.
func (c *Client) Notify(method string, params any) error {
	if c.closed.Load() {
		return errors.New("lsp client is closed")
	}
	msg := Message{
		JSONRPC: jsonRPCVersion,
		Method:  method,
	}
	if params != nil {
		raw, err := json.Marshal(params)
		if err != nil {
			return fmt.Errorf("marshal notification params: %w", err)
		}
		msg.Params = raw
	}
	return c.write(msg)
}

// Shutdown asks the LSP server to shut down and waits for process exit.
func (c *Client) Shutdown(ctx context.Context) error {
	if c.closed.Load() {
		return nil
	}
	if _, err := c.Request(ctx, "shutdown", nil); err != nil {
		return err
	}
	if err := c.Notify("exit", nil); err != nil {
		return err
	}
	select {
	case err := <-c.waitCh:
		c.closed.Store(true)
		<-c.readDone
		return err
	case <-ctx.Done():
		_ = c.Close()
		return ctx.Err()
	}
}

// Close forcefully stops the LSP process and unblocks pending requests.
func (c *Client) Close() error {
	if c.closed.Swap(true) {
		return nil
	}
	c.closePending(errors.New("lsp client is closed"))
	_ = c.stdin.Close()
	if c.cmd.Process != nil {
		_ = c.cmd.Process.Kill()
	}
	if err, ok := <-c.waitCh; ok {
		<-c.readDone
		return err
	}
	<-c.readDone
	return nil
}

func (c *Client) write(msg Message) error {
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	if err := writeMessage(c.stdin, msg); err != nil {
		return fmt.Errorf("write LSP message: %w", err)
	}
	return nil
}

func (c *Client) readLoop() {
	defer close(c.readDone)
	defer close(c.notifCh)

	for {
		msg, err := readMessage(c.stdout)
		if err != nil {
			if !c.closed.Load() {
				c.closePending(err)
			}
			return
		}
		if msg.Method != "" && isEmptyID(msg.ID) {
			select {
			case c.notifCh <- ServerNotification{Method: msg.Method, Params: msg.Params}:
			default:
				log.Printf("lsp: notification channel full, dropping server notification %q", msg.Method)
			}
			continue
		}
		key, ok := idKey(msg.ID)
		if !ok {
			continue
		}
		value, ok := c.pending.Load(key)
		if !ok {
			continue
		}
		respCh := value.(chan pendingResponse)
		resp := pendingResponse{result: msg.Result}
		if msg.Error != nil {
			resp.err = msg.Error
		}
		respCh <- resp
	}
}

func (c *Client) closePending(err error) {
	c.pending.Range(func(key, value any) bool {
		c.pending.Delete(key)
		respCh := value.(chan pendingResponse)
		select {
		case respCh <- pendingResponse{err: err}:
		default:
		}
		return true
	})
}

func isEmptyID(id any) bool {
	switch v := id.(type) {
	case nil:
		return true
	case string:
		return v == ""
	default:
		return false
	}
}
