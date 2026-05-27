# 需求分析

## 背景

v1.3 polyglot worker 路线决定用 Joern v4 统一承载 Rust / C / C++ / Python 的静态分析。Step 4 已交付 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`，可把 Joern CPG 转成 ADR-0004 IR proto bytes。Step 5 要把该脚本包装成 production worker 容器，并通过现有 Go worker shim 调度。

## 目标

- 新增 `pkg/analyzer/joern`，实现现有 `analyzer.Analyzer` 接口。
- 通过 Joern frontend 先生成 CPG，再调用 Step 4 `cpg-to-ir.sc` 输出 IR proto。
- 支持 `rust` / `c` / `cpp` / `python` 四种语言，注册为 `joern-rust` / `joern-c` / `joern-cpp` / `joern-python`。
- 新增 `CS_JOERN_ENGINE` 配置和 router 逻辑；开启后上述四种语言走 Joern，Rust LSP 路线保留为 fallback。
- 新增 `worker-joern` Docker image，把 worker binary、Joern CLI 和 `cpg-to-ir.sc` 打包进镜像。
- docker-compose 中将 `worker-rust-runtime` 切到 worker-joern 镜像并启用 `CS_JOERN_ENGINE=true`。

## 非目标

- 不修改 Step 4 的 Scala 脚本。
- 不新增 C / C++ / Python runtime service；Step 5 只切换现有 `worker-rust-runtime`。
- 不跑 tokio fixture 端到端；按 brief，Step 7 统一收工时再跑。
- 不改 ADR-0004 词表和 writer 语义。
- 不提交 Git commit；改动保留在 working tree。

## 输入输出

- 输入：source checkout 目录。
- 中间产物：Joern frontend 生成的 `cpg.bin`。
- 输出：`irv1.AnalysisResult` proto，供现有 worker 和 Neo4j writer 使用。

## 影响范围

- Go analyzer 注册、配置、路由。
- worker Docker image 构建。
- docker-compose 的 Rust runtime service。
- 新增单元测试和 integration build-tag 测试入口。

## 约束

- 架构必须遵守 brief §1：Go shim + Joern subprocess + Step 4 `cpg-to-ir.sc`。
- Joern subprocess 超时默认 60 分钟。
- Joern 默认路径为 `/opt/joern/joern-cli/joern`，脚本默认 `/opt/cpg-to-ir.sc`。
- 落盘文档使用新加坡中文。

## 验收标准

- `go test ./pkg/analyzer/joern/...` 通过。
- `docker build -f deployments/docker/worker-joern/Dockerfile -t code-scalpel-worker-joern:latest .` 通过。
- `docker run --rm code-scalpel-worker-joern:latest bash -c 'joern --version'` 输出 Joern v4.x。
- `docker compose -f deployments/docker-compose.yml config --quiet` 通过。

