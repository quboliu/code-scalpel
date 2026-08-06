# 03-方案设计：W2 LSP client + Java/Rust analyzer 框架

> task-id：202605270000-v1.2-W2-analyzer-framework

---

## 1. 双 codex 模型策略

| Track | Worktree | 模型 |
|---|---|---|
| A | `feat/v1.2-W2.spark` | `gpt-5.3-codex-spark` |
| B | `feat/v1.2-W2.gpt55h` | 默认（gpt-5.5 high） |

跑同 prompt；Claude 选优。W1-W3 历史经验：通常 GPT-5.5 High 工整度更好。

## 2. 文件落点

### 2.1 `pkg/analyzer/lsp/` 共用 LSP client

```go
// pkg/analyzer/lsp/client.go
type Client struct {
    cmd     *exec.Cmd
    stdin   io.WriteCloser
    stdout  *bufio.Reader
    stderr  io.ReadCloser
    nextID  atomic.Int64
    closed  atomic.Bool
}

func NewClient(cmd string, args []string) (*Client, error)
func (c *Client) Initialize(ctx, rootURI, capabilities) (*InitializeResult, error)
func (c *Client) Request(ctx, method, params) (json.RawMessage, error)
func (c *Client) Notify(method, params) error
func (c *Client) Shutdown(ctx) error  // 发 shutdown + exit，等进程退出
func (c *Client) Close() error
```

### 2.2 `pkg/analyzer/javajdt/` Java analyzer

```go
// pkg/analyzer/javajdt/analyzer.go
type JdtAnalyzer struct {
    cfg JdtConfig
}

type JdtConfig struct {
    JdtLsHome   string  // 默认 /opt/jdt.ls
    JavaCmd     string  // 默认 "java"
    Workspace   string  // 默认 /tmp/jdt-workspace
    HeapMax     string  // 默认 "512m"
}

func New(cfg JdtConfig) *JdtAnalyzer
func (a *JdtAnalyzer) Language() string { return "java-jdt" }
func (a *JdtAnalyzer) Analyze(ctx, rootDir) (*irv1.AnalysisResult, error) {
    // 1. 启 jdt.ls 进程 (按 W1 spike 修后逻辑：glob launcher + arch config)
    // 2. lsp.Initialize(rootDir → URI)
    // 3. STUB: return empty AnalysisResult{} (W3 填实)
    // 4. Shutdown LSP
}
```

`pkg/analyzer/javajdt/jdt_process.go`:

```go
const (
    JdtLsVersion = "1.41.0"  // W2 锁版本
    JdtLsDate    = "202502261506"  // milestone date
)

var jdtJvmFlags = []string{
    "-Declipse.application=org.eclipse.jdt.ls.core.id1",
    "-Dosgi.bundles.defaultStartLevel=4",
    "-Declipse.product=org.eclipse.jdt.ls.core.product",
    "-Dlog.level=ALL",
    // -Xmx 由 JdtConfig.HeapMax 注入
}

func resolveLauncherJar(home string) (string, error) {
    pattern := filepath.Join(home, "plugins", "org.eclipse.equinox.launcher_*.jar")
    matches, err := filepath.Glob(pattern)
    if err != nil { return "", err }
    if len(matches) == 0 { return "", fmt.Errorf("no launcher jar in %s/plugins/", home) }
    return matches[0], nil
}

func resolveConfigDir(home string) string {
    // arch-aware: GOARCH=arm64 → config_linux_arm; else → config_linux
    // GOOS=darwin → config_mac{,_arm}
    switch runtime.GOOS {
    case "linux":
        if runtime.GOARCH == "arm64" {
            return filepath.Join(home, "config_linux_arm")
        }
        return filepath.Join(home, "config_linux")
    case "darwin":
        if runtime.GOARCH == "arm64" {
            return filepath.Join(home, "config_mac_arm")
        }
        return filepath.Join(home, "config_mac")
    default:
        return filepath.Join(home, "config_linux") // best effort
    }
}
```

### 2.3 `pkg/analyzer/rustanalyzer/` Rust analyzer

```go
// pkg/analyzer/rustanalyzer/analyzer.go
type RustAnalyzerAnalyzer struct {  // Yes, the name is intentional (engine type "rust-analyzer")
    cfg RaConfig
}

type RaConfig struct {
    RaCmd     string  // 默认 "rust-analyzer"
    MaxMemoryMB int    // 默认 1024
}

func New(cfg RaConfig) *RustAnalyzerAnalyzer
func (a *RustAnalyzerAnalyzer) Language() string { return "rust-analyzer" }
func (a *RustAnalyzerAnalyzer) Analyze(ctx, rootDir) (*irv1.AnalysisResult, error) {
    // 1. 启 rust-analyzer 进程
    // 2. lsp.Initialize
    // 3. STUB: empty IR
    // 4. Shutdown
}
```

### 2.4 Registry 注册

`pkg/analyzer/registry.go`（在 NewRegistry 后追加）：

```go
func RegisterDefaultAnalyzers(registry *Registry, cfg config.Config) {
    // 已有：treesitter analyzers + Go analyzer
    if cfg.JavaEngine {
        registry.Register(javajdt.New(javajdt.DefaultConfig()))
    }
    if cfg.RustEngine {
        registry.Register(rustanalyzer.New(rustanalyzer.DefaultConfig()))
    }
}
```

但 registry 用 language string key（"java" / "rust"）；JdtAnalyzer.Language() = "java-jdt"（区分 treesitter "java"）。

调用方按"语言路由策略"决定选哪个：

```go
// pkg/analyzer/router.go (W2 新)
func Resolve(registry, projectLang, cfg) Analyzer {
    if projectLang == "java" && cfg.JavaEngine {
        if a, err := registry.Get("java-jdt"); err == nil { return a }
    }
    // 默认 fallback 到 treesitter
    if a, err := registry.Get(projectLang); err == nil { return a }
    return nil
}
```

### 2.5 单测策略

Mock LSP server：另起一个 `os/exec` 子进程跑 `bash -c "..."`，从 stdin 读 Content-Length 包 → 写 predefined response。

```go
// pkg/analyzer/lsp/mock_test.go
func newMockLSPServer(t *testing.T, responses []string) (cmd string, args []string)

// pkg/analyzer/lsp/client_test.go
func TestClient_Initialize(t *testing.T) {
    cmd, args := newMockLSPServer(t, []string{
        `{"jsonrpc":"2.0","id":1,"result":{"capabilities":{}}}`,
    })
    client, _ := NewClient(cmd, args)
    result, err := client.Initialize(ctx, "file:///workspace", nil)
    assert.NoError(err)
    assert.NotNil(result.Capabilities)
}
```

不依赖真 jdt.ls / rust-analyzer 跑（CI 友好）。

### 2.6 Dockerfile 修复（坑 1）

`deployments/docker/worker-java/Dockerfile`:

```diff
-# 用 snapshots/latest 稳定链接；生产建议锁版本（W2 实施时改用具体 milestone）
-RUN mkdir -p /opt/jdt.ls && \
-    curl -fsSL "https://download.eclipse.org/jdtls/snapshots/jdt-language-server-latest.tar.gz" \
-    | tar -xz -C /opt/jdt.ls
+# 锁 jdt.ls milestone version (W2 production)
+ARG JDT_LS_VERSION=1.41.0
+ARG JDT_LS_DATE=202502261506
+RUN mkdir -p /opt/jdt.ls && \
+    curl -fsSL "https://download.eclipse.org/jdtls/milestones/${JDT_LS_VERSION}/jdt-language-server-${JDT_LS_VERSION}-${JDT_LS_DATE}.tar.gz" \
+    | tar -xz -C /opt/jdt.ls
```

注意：W2 实施前需要确认 1.41.0 + date 真存在（jdt.ls release schedule）。如版本不存在，spike 期间用 snapshots/latest 可继续；commit 备注。

### 2.7 删 `pkg/analyzer/spike/`

W2 实施完留下 production analyzer 后，spike 代码不再需要（保留 LSP client 框架在 pkg/analyzer/lsp/）。删 `pkg/analyzer/spike/`，在 ADR-0006/0007 备注 spike 已升 production。

## 3. 角色分工

| 任务 | 谁 |
|---|---|
| 修 4 个坑（Dockerfile + spike code 删除）| Claude |
| 写 sub-task 设计稿 | Claude（本 03-design.md）|
| Codex 双模型实施 LSP client + 2 analyzer | Codex spark + gpt-5.5 high |
| Claude 选优 + 合 main | Claude |
| docker container 内验证 LSP initialize | Claude（W2 末，类似 W1 spike）|

## 4. W2 验收

按 01 §8。具体：

```bash
GOCACHE=/tmp/go-build-cache go build ./pkg/analyzer/...
GOCACHE=/tmp/go-build-cache go test ./pkg/analyzer/lsp/... \
  ./pkg/analyzer/javajdt/... ./pkg/analyzer/rustanalyzer/...
GOCACHE=/tmp/go-build-cache go vet ./pkg/analyzer/...

# Container 内验证（替代 spike）
docker run --rm -v $(pwd):/workspace -w /workspace cs-spike-java:v1.2 \
  bash -c "GOCACHE=/tmp/gocache go build -buildvcs=false -o /tmp/jdt-test ./pkg/analyzer/javajdt/cmd/jdt-test/ && /tmp/jdt-test"
# 预期：起 jdt.ls + initialize ok + shutdown clean
```

## 5. 风险

| 风险 | 缓解 |
|---|---|
| jdt.ls 1.41.0 + 该日期不存在 | 试错；不行回退到 1.40.0 / snapshots/latest 临时；commit 备注 next bump |
| LSP client 并发 ID 匹配 bug | 用 atomic.Int64 nextID + sync.Map 等响应 |
| 双模型实现差异大 | Claude 选优；倾向 gpt55h |
| LSP shutdown 卡 | 加 timeout（W2 hardcode 10s）|
