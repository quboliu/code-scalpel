# 验证记录

## 实际验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/code-scalpel-go-build GOLANGCI_LINT_CACHE=/tmp/code-scalpel-golangci-cache ~/go/bin/golangci-lint run --timeout=180s` | 通过 | 输出 `0 issues.` |
| `GOCACHE=/tmp/code-scalpel-go-build go build ./...` | 通过 | exit 0；沙箱无法写 `~/go/pkg/mod` stat cache，Go 工具打印只读警告但构建成功 |
| `GOCACHE=/tmp/code-scalpel-go-build go vet ./...` | 通过 | exit 0 |
| `GOCACHE=/tmp/code-scalpel-go-build go test ./pkg/... ./internal/...` | 通过 | 首次因 `httptest.NewServer` 需要监听本地端口而在沙箱失败；改为 in-memory `RoundTripper` 后通过 |

## 失败与处理

首次执行 `go test ./pkg/... ./internal/...` 时，`pkg/diagramsets` 的 thumbnail 测试通过 `httptest.NewServer` 监听本地端口，在当前沙箱报 `socket: operation not permitted`。处理方式是保留 `ThumbnailRenderer.Render -> httpRender` 路径不变，把测试后端改成自定义 `RoundTripper`，避免真实 socket，同时继续覆盖 2xx sanitize、4xx terminal、5xx transient、非 SVG 拒绝等行为。

## 禁止路径确认

本任务未编辑 `.golangci.yml`、`.golangci.bck.yml`、`.github/`、`deployments/ci/`、`web/`。任务开始前这些路径中已有的工作区改动仍保留原状。
