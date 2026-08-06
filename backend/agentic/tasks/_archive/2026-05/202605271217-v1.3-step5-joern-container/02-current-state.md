# 现状分析

## 当前实现位置

- `pkg/analyzer/analyzer.go` 定义统一 `Analyzer` 接口和语言常量。
- `pkg/analyzer/router.go` 已有 `EngineFlags`，目前支持 `JavaEngine`、`JavaEngineSoot`、`RustEngine`。
- `cmd/worker/main.go` 启动时注册 Java JDT、Java SootUp、Rust analyzer，并把 engine flags 传入 worker。
- `pkg/worker/worker.go` 的 `analyzerForJob()` 已通过 `analyzer.Resolve()` 做每个 job 的 analyzer 路由。
- `pkg/analyzer/javasoot/analyzer.go` 已是 Go shim + subprocess + proto unmarshal 的生产模板。
- `deployments/docker/worker-rust/Dockerfile` 当前打包 rust-analyzer LSP worker。
- `deployments/docker-compose.yml` 的 `worker-rust-runtime` 当前使用 `worker-rust` 镜像并设置 `CS_RUST_ENGINE=true`。

## 关键路径

1. worker 启动读取 `LANGUAGE` 和 engine env。
2. worker 注册 analyzer 到 `analyzer.DefaultRegistry`。
3. 处理 job 时调用 `analyzer.Resolve(registry, lang, flags)`。
4. 被选中的 analyzer 执行 `Analyze(ctx, rootDir)`，返回 `AnalysisResult`。
5. 现有 worker 继续写入 Neo4j。

## 已知缺口

- 没有 `CS_JOERN_ENGINE` 配置字段。
- router 无法把 rust/c/cpp/python 路由到 Joern analyzer。
- 没有 `pkg/analyzer/joern` shim。
- 没有 production worker-joern 镜像。
- compose 未切换 Rust runtime 到 Joern。

## 影响上下游

- 上游 job queue、S3 下载、sandbox 解压和 Neo4j writer 不需要改动。
- 下游 writer 接收同一份 `AnalysisResult` proto，不需要知道 Joern 来源。
- `CS_RUST_ENGINE=true` 路线保留；`CS_JOERN_ENGINE=true` 时 Joern 优先。

