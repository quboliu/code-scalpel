# 01-需求：v1.2 W11 — Rust e2e in docker

> task-id：202605262134-v1.2-W11-rust-e2e-docker
> 等级：A

## 背景

W8/W9 在 mock LSP 单测层完整。但 mock 与真 rust-analyzer 输出差异需要 e2e
验证（W6 经验：jdt.ls 真跑后 detail/嵌套与 mock 差很大）。W11 镜像 Java W6
模式产出 Rust e2e harness。

## 目标

- 新增 `cmd/spike-rust/main.go`：独立 binary，封装 `rustanalyzer.Analyze`，落 IR JSON snapshot
- 新增 `scripts/spike-rust-e2e.sh`：docker 套壳；自动 build `cs-spike-rust:v1.2` 镜像（`deployments/docker/worker-rust/Dockerfile` 已 ready）+ 跑 binary + jq 验证
- 真跑 snapshot 落盘到 `agentic/tasks/<task-id>/baseline/sample.ir.json`
- 验证阈值与当前 W8/W9 累计水平对齐（≥10 NT；EdgeType ≥0 W9 land 后再升）

## 非目标

- 改 `pkg/analyzer/rustanalyzer/`（已被 W8/W9 独立管理）
- 扩 `example/testdata/rust-spike/` fixture（W8 已覆盖足够）
- 修 rust-analyzer 真跑 vs mock 的潜在 bootstrap 问题（留 W12 / W14）

## 影响范围

- 新增：`cmd/spike-rust/main.go`
- 新增：`scripts/spike-rust-e2e.sh`
- 新增：`agentic/tasks/<task-id>/baseline/sample.ir.json`（首次真跑产物）

## 约束

- 镜像 `cmd/spike-jdt/main.go` + `scripts/spike-java-e2e.sh`
- docker 镜像名 `cs-spike-rust:v1.2`
- 落盘文档新加坡中文
- 不污染 `skills/`

## 风险

- rust-analyzer 可能撞 W6 同型 workspace bootstrap 坑（jdt.ls isolated 模式）→ W11 仅产 harness + baseline，如出现 gap 留 W12 修
- ARM64 Linux 上 rust-analyzer 行为差异 → W6 Dockerfile 已用 ARM64 兼容 rustup component

## 验收

- `go build ./cmd/spike-rust/...` PASS
- `bash scripts/spike-rust-e2e.sh` 能 build + run（snapshot 落盘；NodeType ≥10）
- baseline 文件 committed
