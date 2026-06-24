# 方案设计

## 候选方案

### 方案 A：Go shim 直接 fork Joern CLI

- Go analyzer 负责创建临时目录、调用 frontend 生成 CPG、调用 `joern --script` 生成 IR proto、读取 proto 并 unmarshal。
- 优点：完全复用现有 worker queue / S3 / writer；与 `javasoot` shim 一致。
- 缺点：subprocess 参数和输出路径需要在 Go 侧严格约束。

### 方案 B：新增独立 Joern worker 入口

- 在容器内增加独立 shell/Scala/Java wrapper，worker 再调用 wrapper。
- 优点：Go 侧代码更少。
- 缺点：偏离 brief §1，增加一层不必要运维表面。

## 最终方案

采用方案 A。

## 变更点

- 新增 `pkg/analyzer/joern/analyzer.go`：
  - `JoernConfig{JoernBin, ScriptPath, FrontendDir, HeapMax, Timeout}`。
  - `New(language, cfg)` 创建单语言 analyzer。
  - `RegisterAll(registry, cfg)` 注册四个 analyzer。
  - frontend 命令：
    - Rust：`rust2cpg <source> --output <tmp/cpg.bin>`
    - C：`c2cpg.sh <source> --output <tmp/cpg.bin>`
    - C++：`c2cpg.sh <source> --output <tmp/cpg.bin>`
    - Python：`pysrc2cpg <source> --output <tmp/cpg.bin>`
  - Joern 命令：
    - `joern --script /opt/cpg-to-ir.sc --param cpgPath=<tmp/cpg.bin> --param outPath=<tmp/ir.bin> --param language=<lang>`
  - 输出 `AnalyzerVersion=joern-v4-cpg-to-ir-v0.1`。
- 新增 joern 单元测试：
  - mock frontend 写 `cpg.bin`。
  - mock joern 写 proto 到 `outPath`。
  - 验证命令参数和 proto unmarshal。
- 新增 build tag `integration` 测试入口，需真实 Joern CLI 环境才运行。
- 修改 `pkg/analyzer/router.go`：
  - `EngineFlags` 增加 `JoernEngine`。
  - `JoernEngine=true` 且语言为 rust/c/cpp/python 时优先返回 `joern-<lang>`。
- 修改 `internal/config/config.go`：
  - `WorkerConfig.JoernEngine` 读取 `CS_JOERN_ENGINE`，默认 false。
- 修改 `cmd/worker/main.go`：
  - 注册 Joern analyzer。
  - 传递 `cfg.Worker.JoernEngine`。
- 新增 `deployments/docker/worker-joern/Dockerfile` 和 `.dockerignore`。
- 修改 `deployments/docker-compose.yml` 的 `worker-rust-runtime`。

## 兼容性

- 默认 `CS_JOERN_ENGINE=false`，现有行为不变。
- Rust fallback 仍可通过 `CS_RUST_ENGINE=true` 使用 rust-analyzer。
- `CS_JOERN_ENGINE=true` 优先级高于 `CS_RUST_ENGINE=true`。

## 回滚方案

- compose 中把 `worker-rust-runtime` dockerfile/image/env 改回 `worker-rust` 与 `CS_RUST_ENGINE=true`。
- 或运行时把 `CS_JOERN_ENGINE=false`，恢复到原 analyzer 路由。

## 验证方案

- 跑 Joern analyzer 单元测试。
- 构建 worker-joern 镜像。
- 在镜像内执行 `joern --version`。
- 跑 compose config 静态检查。
- tokio fixture e2e 留 Step 7 统一执行，本步骤只在文档中说明未执行。

