# 05-交付总结：W2 framework

> task-id：202605270000-v1.2-W2-analyzer-framework
> 状态：✅ 代码级闭环完成

本任务已将 W1 spike 通路升级为 W2 production 框架：新增 `pkg/analyzer/lsp/` 共用 stdio JSON-RPC/LSP client，支持 initialize、通用 request、notification、shutdown 与强制 close；新增 `pkg/analyzer/javajdt/` 与 `pkg/analyzer/rustanalyzer/` 两个 analyzer stub，均实现现有 `Analyzer` interface 并通过 mock LSP server 完成 initialize/shutdown 后返回空 IR；新增 `pkg/analyzer/router.go`，按 `JavaEngine` / `RustEngine` feature flag 在 JDT、rust-analyzer 与原 treesitter analyzer 之间路由。

W1 的 4 个坑已处理：`worker-java` Dockerfile 从 `snapshots/latest` 改为 `JDT_LS_VERSION=1.41.0` / `JDT_LS_DATE=202502261506` milestone URL；JDT config dir 按 `runtime.GOOS` + `runtime.GOARCH` 选择；JVM `-D` flags 抽为 `jdtJvmFlags`；launcher jar 改用 `filepath.Glob` 解析。`pkg/analyzer/spike/` 已删除，`example/testdata/{rust-spike,java-spike}/` 未改动；两个 worker Dockerfile 的默认 CMD 也不再引用已删除的 spike 入口。

验证已通过：`go build ./pkg/analyzer/...`、指定的 lsp/javajdt/rustanalyzer 单测、`go vet ./pkg/analyzer/...` 均通过；额外跑了 `pkg/analyzer` router 单测与 `internal/config` flag 单测。Docker container 内真实 JDT/rust-analyzer smoke 未执行，本轮受限网络下也未验证 milestone URL 存在性；后续合入前如要验证镜像，应在可联网环境执行 Docker build/smoke。

提交状态：代码与文档已落盘，但本环境无法写入 worktree 的 git index，`git add ...` 失败于 `.git/worktrees/v1.2-W2.gpt55h/index.lock: Read-only file system`；因此未能在本轮创建 commit。
