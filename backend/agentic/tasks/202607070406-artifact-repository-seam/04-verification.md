# 04 验证记录

## 文档信息

- Task ID: 202607070406-artifact-repository-seam
- 需求标题: artifact 包引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex

## 1. 验证计划

- `go vet ./pkg/api/artifact/...`
- `go test -count=1 ./pkg/api/artifact/...`
- `go build ./cmd/server`
- `go build ./...`

## 2. 实际验证结果

| 序号 | 命令 | 结果 | 输出 |
| --- | --- | --- | --- |
| 1 | `go vet ./pkg/api/artifact/...` | 失败，exit 1 | `pattern ./pkg/api/artifact/...: open /home/quboliu/.cache/go-build/00/00d06e1aaf2c496877de280e5f727efef1a1f6858a5353d34c192c8c6aa3f45f-a: read-only file system` |
| 2 | `GOCACHE=/tmp/go-build-cache go vet ./pkg/api/artifact/...` | 通过，exit 0 | 无输出 |
| 3 | `GOCACHE=/tmp/go-build-cache go test -count=1 ./pkg/api/artifact/...` | 通过，exit 0 | `ok  	github.com/quboliu/code-scalpel/backend/pkg/api/artifact	0.025s` |
| 4 | `GOCACHE=/tmp/go-build-cache go build ./cmd/server` | 通过，exit 0 | `go: writing stat cache: open /home/quboliu/go/pkg/mod/cache/download/github.com/quboliu/code-scalpel/backend/@v/v0.0.0-20260707082112-3a140cd66073.info136521018.tmp: read-only file system` |
| 5 | `GOCACHE=/tmp/go-build-cache go build ./...` | 通过，exit 0 | `go: writing stat cache: open /home/quboliu/go/pkg/mod/cache/download/github.com/quboliu/code-scalpel/backend/@v/v0.0.0-20260707082112-3a140cd66073.info140118029.tmp: read-only file system` |

补充说明：默认 Go build cache 位于只读的 `/home/quboliu/.cache/go-build`，因此 artifact 包验证改用 `GOCACHE=/tmp/go-build-cache`。执行过程中 `HEAD` 被外部并行提交推进到 `3a140cd`，doccollection seam 的 router 构造阻塞随该提交消失；我未执行 `git commit`。

## 3. 结论

在可写 GOCACHE 下，artifact 包 vet、artifact 包测试、server 构建和全仓构建均通过。两条 build 命令仍输出只读 module stat cache 警告，但退出码为 0。
