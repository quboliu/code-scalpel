# 02 现状分析

## 文档信息

- Task ID: 202605271217-v1.3-step6-ts-worker
- 需求标题: Step 6：TypeScript Compiler API worker（Node.js）
- 日期: 2026-05-27
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/analyzer/analyzer.go` | 定义语言常量与 analyzer 接口。 | 是，新增 TS/JS 语言常量。 |
| `pkg/analyzer/router.go` | 根据语言和 engine flag 选择 analyzer。 | 是，新增 `TypescriptEngine` 逻辑。 |
| `internal/config/config.go` | 环境变量映射到 `WorkerConfig`。 | 是，新增 `CS_TYPESCRIPT_ENGINE`。 |
| `cmd/worker/main.go` | worker 启动时注册 analyzer 并传 engine flags。 | 是，注册 `typescript-tsc`。 |
| `pkg/analyzer/javasoot/analyzer.go` | Step 3 已落地的 subprocess shim 模板。 | 否，作为参考。 |
| `proto/ir/v1/analysis.proto` | IR 输出契约。 | 否，直接复用。 |
| `deployments/docker-compose.yml` | worker runtime service 定义。 | 是，新增 `worker-ts-runtime`。 |

## 2. 当前数据流 / 调用链

```text
queue job
  -> Go worker 从 S3 下载 source zip 并解压到 rootDir
  -> worker.analyzerForJob()
  -> analyzer.Resolve(registry, language, EngineFlags)
  -> language analyzer Analyze(rootDir)
  -> Go worker writer 写 Neo4j
```

当前 `Resolve` 只支持 Java 的 JDT/SootUp engine 和 Rust analyzer engine。TS/JS 语言没有常量、没有默认 analyzer，也没有 engine flag，因此 `language=typescript` 或 `language=javascript` 目前会被视为 unsupported。

## 3. 当前实现机制

### 3.1 Go worker

- `cmd/worker/main.go` 会注册 `java-jdt`、`java-sootup`、`rust-analyzer`，并通过 blank import 注册 treesitter 与 Go analyzer。
- worker 构造时传入 baseline analyzer；执行 job 前 `worker.analyzerForJob()` 会再次调用 `analyzer.Resolve`，因此 engine analyzer 必须注册在 `DefaultRegistry`。
- Step 3 的 `javasoot` shim 已证明 subprocess stdout proto bytes → Go `proto.Unmarshal` 是现有架构可接受模式。

### 3.2 IR / ADR 词表

- `analysis.proto` 已有 18 类 `NodeType` 和 33 类 `EdgeType`，本任务不需要扩展。
- 本任务第一阶段边可映射到既有 `CONTAINS`、`DEFINES`、`CALLS`、`IMPORTS`、`EXTENDS`、`IMPLEMENTS`。
- ADR-0004 要求 `CALLS` source/target 都是 `FUNCTION` 或 `METHOD`，`IMPORTS` source 为 `PACKAGE`/`FILE`/`MODULE`，target 为 package/module/type/function/method 等合法节点。

### 3.3 Docker

- 仓库已有 `deployments/docker/worker-java-soot/Dockerfile` 的多 stage worker 模式可参考。
- `deployments/docker-compose.yml` 目前有 Go、Java、Rust、generation worker service，没有 TS runtime service。

## 4. 已知问题

- 当前仓库无法接收 TypeScript/JavaScript analysis job。
- `SupportedLanguages()` 缺少 TS/JS，前置校验或 UI/后端可能无法列出这两个语言。
- 没有 Node 端 proto emitter，必须新增 npm 工程并保证 stdout 二进制纯净。
- 无 tsconfig 的 fixture 仍需可分析，否则 AC-4 的小 fixture 不成立。

## 5. 上下游影响

### 5.1 上游依赖

- S3 下载和 source 解压仍由 Go worker 负责。
- Node worker 只需要本地 source path，不直接接触对象存储或数据库。
- Docker build 需要 npm 与 Go module 下载能力。

### 5.2 下游影响

- Neo4j writer 消费同一 IR，不需要 schema 变更。
- TS/JS job 会新增一个独立 queue listener language channel，compose service 端口使用 9094:9091；generation worker 当前也映射 9094:9094，不冲突。

## 6. 现状结论

- 当前方案是否满足需求: 不满足，TypeScript/JavaScript analyzer 尚未存在。
- 主要缺口: Go shim、Node Compiler API worker、router/config/registration、Docker/compose。
- 后续设计重点: 保持 subprocess 边界清晰，确保 proto stdout 可被 Go 解码，并用小 fixture 证明 `CALLS` 边真实产出。
