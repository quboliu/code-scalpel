package lsp

import (
	"context"
	"encoding/json"
	"testing"
	"time"
)

func TestClient_Initialize(t *testing.T) {
	cmd, args := newMockLSPServer(t)
	client, err := NewClient(cmd, args)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer client.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	result, err := client.Initialize(ctx, "file:///workspace", nil)
	if err != nil {
		t.Fatalf("Initialize() error = %v", err)
	}
	if got := result.Capabilities["hoverProvider"]; got != true {
		t.Fatalf("hoverProvider = %v, want true", got)
	}
}

func TestClient_RequestResponseMatching(t *testing.T) {
	cmd, args := newMockLSPServer(t)
	client, err := NewClient(cmd, args)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer client.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	raw, err := client.Request(ctx, "workspace/executeCommand", map[string]any{"command": "mock"})
	if err != nil {
		t.Fatalf("Request() error = %v", err)
	}
	var result struct {
		OK bool `json:"ok"`
	}
	if err := json.Unmarshal(raw, &result); err != nil {
		t.Fatalf("unmarshal result: %v", err)
	}
	if !result.OK {
		t.Fatal("result.OK = false, want true")
	}
}

func TestClient_ServerNotificationsRoutedWithoutBreakingRequests(t *testing.T) {
	cmd, args := newMockLSPServer(t)
	client, err := NewClient(cmd, args)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer client.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	raw, err := client.Request(ctx, "mock/sendNotification", nil)
	if err != nil {
		t.Fatalf("Request() error = %v", err)
	}
	var result struct {
		OK bool `json:"ok"`
	}
	if err := json.Unmarshal(raw, &result); err != nil {
		t.Fatalf("unmarshal result: %v", err)
	}
	if !result.OK {
		t.Fatal("result.OK = false, want true")
	}

	select {
	case n := <-client.Notifications():
		if n.Method != "language/status" {
			t.Fatalf("notification method = %q, want language/status", n.Method)
		}
		var params struct {
			Type string `json:"type"`
		}
		if err := json.Unmarshal(n.Params, &params); err != nil {
			t.Fatalf("unmarshal notification params: %v", err)
		}
		if params.Type != "Ready" {
			t.Fatalf("notification type = %q, want Ready", params.Type)
		}
	case <-time.After(100 * time.Millisecond):
		t.Fatal("notification not received within 100ms")
	}
}

func TestClient_RequestResponseMatchingOutOfOrder(t *testing.T) {
	cmd, args := newMockLSPServer(t)
	client, err := NewClient(cmd, args)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}
	defer client.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	slowCh := make(chan response, 1)
	fastCh := make(chan response, 1)
	go func() {
		raw, err := client.Request(ctx, "mock/slow", nil)
		slowCh <- decodeName(raw, err)
	}()
	go func() {
		raw, err := client.Request(ctx, "mock/fast", nil)
		fastCh <- decodeName(raw, err)
	}()

	fast := <-fastCh
	if fast.err != nil {
		t.Fatalf("fast request error = %v", fast.err)
	}
	if fast.name != "fast" {
		t.Fatalf("fast response = %q, want fast", fast.name)
	}
	slow := <-slowCh
	if slow.err != nil {
		t.Fatalf("slow request error = %v", slow.err)
	}
	if slow.name != "slow" {
		t.Fatalf("slow response = %q, want slow", slow.name)
	}
}

func TestClient_Shutdown(t *testing.T) {
	cmd, args := newMockLSPServer(t)
	client, err := NewClient(cmd, args)
	if err != nil {
		t.Fatalf("NewClient() error = %v", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := client.Shutdown(ctx); err != nil {
		t.Fatalf("Shutdown() error = %v", err)
	}
	if !client.closed.Load() {
		t.Fatal("client.closed = false, want true")
	}
}

type response struct {
	name string
	err  error
}

func decodeName(raw json.RawMessage, err error) response {
	if err != nil {
		return response{err: err}
	}
	var result struct {
		Name string `json:"name"`
	}
	if err := json.Unmarshal(raw, &result); err != nil {
		return response{err: err}
	}
	return response{name: result.Name}
}
