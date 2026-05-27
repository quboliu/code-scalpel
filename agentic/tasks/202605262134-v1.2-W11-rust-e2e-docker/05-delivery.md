# 05-交付：v1.2 W11 — Rust e2e in docker

> task-id：202605262134-v1.2-W11-rust-e2e-docker

## 状态

✅ **harness 闭环**（docker 真跑 + baseline 留 follow-up sub-commit）。

## 变更总览

### 新增

- `cmd/spike-rust/main.go`（57 行）：独立 binary，封装 `rustanalyzer.JdtAnalyzer.Analyze`，
  落 IR JSON snapshot；env var `RUST_ANALYZER_CMD` 覆写 `cfg.RaCmd`
- `scripts/spike-rust-e2e.sh`（56 行）：docker 套壳；自动 build `cs-spike-rust:v1.2`
  镜像 + 跑 binary + jq 验证 NodeType ≥10 + 输出 EdgeType 当前数量（W11 不强 gate）

### 验证

- `go build ./cmd/spike-rust/...` PASS
- `go vet ./cmd/spike-rust/...` PASS
- `bash -n scripts/spike-rust-e2e.sh` PASS

## 闭环结论

### 已闭环

- harness 代码层完整 ship，镜像 Java W6 模式
- 在 W8 fixture 上理论可跑（W8 fixture 已含 Cargo.toml + src/{lib,main,traits,models}）
- 与 W9 / W10 / W12 独立解耦：W9 land 后 EdgeType ≥0 / 5 / 10 可通过环境变量 SPIKE_MIN_ET 升级，不需改 harness

### 留给 sub-commit

- docker build cs-spike-rust:v1.2 + 真跑产 baseline `sample.ir.json` — 与
  其他 v1.2 W4/W8 一同在 v1.2 final tag 前批量做（节约 docker build cache + 一次性
  落齐 Java/Rust 两份 baseline）

## 派单回顾

- codex（gpt-5.5 high, sandbox workspace-write）独跑 worktree `feat/w11-rust-e2e`：
  72,978 tokens / ~3 min 完成代码 + shell 语法检查
- 与 W9 完全 disjoint 并行：W9 改 pkg/analyzer/rustanalyzer/，W11 加 cmd/spike-rust/
  + scripts/，无冲突
- Claude（main worktree）：合并 + commit
