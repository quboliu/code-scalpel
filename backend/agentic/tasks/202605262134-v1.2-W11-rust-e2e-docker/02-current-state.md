# 02-现状：v1.2 W11 — Rust e2e in docker

> task-id：202605262134-v1.2-W11-rust-e2e-docker

## 现状

- `pkg/analyzer/rustanalyzer/` W8/W9 实施中：W8 已 ship (b8abe5c)，W9 codex 在 worktree 跑
- `cmd/spike-rust/` ❌ 不存在
- `scripts/spike-rust-e2e.sh` ❌ 不存在
- `deployments/docker/worker-rust/Dockerfile` ✅ W1 已 ready（rust:1.93-slim + rustup component rust-analyzer + Go 1.24.1）
- `example/testdata/rust-spike/` ✅ W8 已 ship（Cargo.toml + src/{main.rs,lib.rs,traits.rs,models/{mod.rs,user.rs}}）

## 镜像基线：Java W6

- `cmd/spike-jdt/main.go`：57 行，flag.Parse + Analyze + json.MarshalIndent + write
- `scripts/spike-java-e2e.sh`：93 行，docker build + docker run + jq 多项阈值验证
- 模式：env var 覆写 image / snapshot / timeout / target root
