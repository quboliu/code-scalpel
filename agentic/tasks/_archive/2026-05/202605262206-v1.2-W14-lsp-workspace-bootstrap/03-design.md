# 03-设计：v1.2 W14 — LSP client notification + workspace ready

> task-id：202605262206-v1.2-W14-lsp-workspace-bootstrap

## 现状（Explore 摸排）

```go
// pkg/analyzer/lsp/client.go:204-228 readLoop
func (c *Client) readLoop() {
    for {
        msg, err := readMessage(c.stdout)
        ...
        key, ok := idKey(msg.ID)
        if !ok {
            continue  // ← server-sent notification 丢弃
        }
        ...
    }
}

// javajdt/analyzer.go:97-101
select {
case <-time.After(workspaceReadyDelay):  // 5s 硬等
case <-ctx.Done():
    return nil, ctx.Err()
}
```

## 方案

### 改动 1：`pkg/analyzer/lsp/client.go` 增加 notification handler

```go
type ServerNotification struct {
    Method string
    Params json.RawMessage
}

// 加 channel-based handler（每个 client 一个 channel，buffered）
type Client struct {
    ...
    notifCh chan ServerNotification  // 新增字段
}

// 工厂方法初始化 channel
func NewClient(...) (*Client, error) {
    c := &Client{
        ...
        notifCh: make(chan ServerNotification, 256),  // 不阻塞 readLoop
    }
    ...
}

// readLoop 把 notification 推到 channel
func (c *Client) readLoop() {
    for {
        msg, err := readMessage(c.stdout)
        ...
        if msg.Method != "" && msg.ID == nil {
            // server-sent notification
            select {
            case c.notifCh <- ServerNotification{Method: msg.Method, Params: msg.Params}:
            default:
                // channel 满，drop（log warning）
            }
            continue
        }
        // 原有响应路由保持不变
        key, ok := idKey(msg.ID)
        ...
    }
}

// 公开 API：暴露 channel
func (c *Client) Notifications() <-chan ServerNotification {
    return c.notifCh
}
```

注意 `msg.Method` 字段 — 看当前 `lspMessage` struct 是否已有 Method 字段；如果没，加。

### 改动 2：javajdt/analyzer.go 用 notification 等 ready

替换 `time.After(workspaceReadyDelay)` 硬 sleep 为：

```go
// 等 jdt.ls 发 language/status state=Ready，超时 fallback 5s
waitJdtReady := func(timeout time.Duration) {
    deadline := time.After(timeout)
    notifCh := client.Notifications()
    for {
        select {
        case n := <-notifCh:
            if n.Method == "language/status" {
                var p struct{ Type string `json:"type"` }
                json.Unmarshal(n.Params, &p)
                if p.Type == "Ready" || p.Type == "Started" {
                    return
                }
            }
        case <-deadline:
            log.Printf("javajdt: workspaceReady timeout, falling back")
            return
        case <-ctx.Done():
            return
        }
    }
}
waitJdtReady(workspaceReadyDelay)
```

### 改动 3：rustanalyzer/analyzer.go 加同款 ready wait

rust-analyzer 发 `$/progress` 通知（含 `cargo metadata done`）或类似 ready 信号。
查 rust-analyzer LSP spec 实际 notif name。fallback 5s。

### 改动 4：mock LSP server 测试

`client_test.go`：
```go
func TestClientNotificationsRouted(t *testing.T) {
    mock := setupMockLSP(...)
    defer mock.Close()
    client, _ := NewClient(...)
    
    // mock 服务器 push 一个通知
    mock.SendNotification("language/status", map[string]string{"type": "Ready"})
    
    select {
    case n := <-client.Notifications():
        if n.Method != "language/status" { t.Fatalf(...) }
    case <-time.After(1*time.Second):
        t.Fatal("notification not received")
    }
}
```

### 改动 5：analyzer_test.go 集成

mock LSP server 在 Initialize 响应后立即 push `language/status Ready` 通知，验证
analyzer Initialize 后 ≤100ms 进入 documentSymbol 阶段（vs 当前 5s 硬等）。

## 兼容性

- 现有 Request/Notify/Initialize/Shutdown API 不变
- 新增 API `Notifications()` 不影响 caller 不消费时（buffered channel 不会回压 readLoop）
- env var `CS_LSP_NOTIFY_DISABLE` 兜底（仅本地调试用，prod 不用）

## 验证

- 新单测 PASS
- javajdt + rustanalyzer 现有 mock 单测全过（向后兼容）
- 实测 mock LSP 发 Ready notification 后 analyzer 启动加快（5s → <100ms）

## 回滚

- 单 commit revert
