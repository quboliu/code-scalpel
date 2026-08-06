# 验证记录

## 静态与单测

使用 `/tmp/code-scalpel-gocache` 作为 `GOCACHE`，因为默认 `/home/quboliu/.cache/go-build` 在当前沙箱内不可写。

| 命令 | 结果 | 输出 |
| --- | --- | --- |
| `GOCACHE=/tmp/code-scalpel-gocache go vet ./pkg/api/diagramset/...` | 通过，exit 0 | 无输出 |
| `GOCACHE=/tmp/code-scalpel-gocache go test -count=1 ./pkg/api/diagramset/...` | 通过，exit 0 | `ok  	github.com/quboliu/code-scalpel/backend/pkg/api/diagramset	0.045s` |

## 构建

| 命令 | 结果 | 输出摘要 |
| --- | --- | --- |
| `GOCACHE=/tmp/code-scalpel-gocache go build ./cmd/server` | 通过，exit 0 | `go: writing stat cache: open /home/quboliu/go/pkg/mod/cache/download/github.com/quboliu/code-scalpel/backend/@v/v0.0.0-20260707082112-3a140cd66073.info585053822.tmp: read-only file system` |
| `GOCACHE=/tmp/code-scalpel-gocache go build ./...` | 通过，exit 0 | `go: writing stat cache: open /home/quboliu/go/pkg/mod/cache/download/github.com/quboliu/code-scalpel/backend/@v/v0.0.0-20260707082112-3a140cd66073.info664558758.tmp: read-only file system` |

说明：两个 build 命令的 exit status 均为 0；输出中的 stat cache warning 来自当前环境下 `/home/quboliu/go/pkg/mod/cache/download/...` 不可写，不影响构建完成。

## 残留扫描

| 命令 | 结果 |
| --- | --- |
| `rg -n "s\\.db\|NewService\\(db\\)\|diagramset\\.NewService\\(r\\.db\\)" pkg/api/diagramset pkg/api/router.go` | exit 1，无匹配；diagramset 服务层没有旧 `s.db`，测试没有旧 `NewService(db)`，router 没有旧 diagramset 构造。 |

## 说明

本任务范围内的 diagramset 包已通过 vet 与单测，server build 与全仓 build 也已通过。当前工作树在验证过程中出现过并行 seam 提交；最终验证基于当前 HEAD 与工作树状态执行。
