# 03-设计：v1.2 W11 — Rust e2e in docker

> task-id：202605262134-v1.2-W11-rust-e2e-docker

## 最终方案

镜像 W6 模式，独立 binary + docker 套壳脚本。

## 变更点

### 新增 `cmd/spike-rust/main.go`（镜像 cmd/spike-jdt/main.go）

```go
package main

import (
    "context"
    "encoding/json"
    "flag"
    "fmt"
    "log"
    "os"
    "path/filepath"
    "time"

    "github.com/quboliu/code-scalpel/backend/pkg/analyzer/rustanalyzer"
)

func main() {
    var (
        rootDir = flag.String("root", "/workspace/example/testdata/rust-spike", "rust source root")
        outFile = flag.String("out", "", "snapshot output path (empty = stdout)")
        timeout = flag.Duration("timeout", 5*time.Minute, "analysis timeout")
    )
    flag.Parse()

    cfg := rustanalyzer.DefaultConfig()
    if raCmd := os.Getenv("RUST_ANALYZER_CMD"); raCmd != "" {
        cfg.RaCmd = raCmd
    }

    analyzer := rustanalyzer.New(cfg)
    ctx, cancel := context.WithTimeout(context.Background(), *timeout)
    defer cancel()

    started := time.Now()
    result, err := analyzer.Analyze(ctx, *rootDir)
    if err != nil {
        log.Fatalf("analyze failed: %v", err)
    }
    log.Printf("analyze finished: nodes=%d edges=%d in %v",
        len(result.Nodes), len(result.Edges), time.Since(started))

    payload, err := json.MarshalIndent(result, "", "  ")
    if err != nil {
        log.Fatalf("marshal failed: %v", err)
    }
    if *outFile == "" {
        fmt.Println(string(payload))
        return
    }
    if err := os.MkdirAll(filepath.Dir(*outFile), 0o755); err != nil {
        log.Fatalf("mkdir output dir failed: %v", err)
    }
    if err := os.WriteFile(*outFile, payload, 0o644); err != nil {
        log.Fatalf("write snapshot failed: %v", err)
    }
    log.Printf("snapshot saved: %s", *outFile)
}
```

### 新增 `scripts/spike-rust-e2e.sh`（镜像 Java 版）

env var：`SPIKE_IMAGE` / `SPIKE_SNAPSHOT` / `SPIKE_TIMEOUT` / `SPIKE_RUST_ROOT` / `SPIKE_SCRIPT_TIMEOUT`。

阈值：
- NodeType ≥10（W8 已达成；mock 测试已验证）
- EdgeType 暂不强 gate（≥0 是 W8 状态；W9 land 后阈值升 ≥5；W10 升 ≥10）
- 节奏：W9 land 后单独 commit 调整阈值

baseline 落到 `agentic/tasks/202605262134-v1.2-W11-rust-e2e-docker/baseline/sample.ir.json`。

## 兼容性 / 回滚

- 不影响其他语言
- 单 commit revert

## 派单分工

- codex（default gpt-5.5 high, sandbox workspace-write）：在 worktree `feat/w11-rust-e2e` 实施代码（不强求真跑 docker；ARM64 容器 build 可能受 codex sandbox 限制，留 Claude 主仓做）
- Claude（main）：合并 + 真跑 docker + baseline 落盘 + commit

## 验收

- `go build ./cmd/spike-rust/...` PASS
- `bash scripts/spike-rust-e2e.sh` 能 build + run（在 Claude 主仓执行）
- baseline `sample.ir.json` 落 task 目录
