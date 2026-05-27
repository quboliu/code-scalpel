# 02 现状分析

## 文档信息

- Task ID: 202605271112-v1.3-step3-soot
- 需求标题: Step 3：SootUp Java worker production 化
- 日期: 2026-05-27
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/analyzer/router.go` | 根据语言和 engine flag 选择 analyzer。 | 是，新增 SootUp 优先级。 |
| `cmd/worker/main.go` | worker 启动时注册 analyzer，读取配置。 | 是，注册 `java-sootup`。 |
| `internal/config/config.go` | 环境变量映射到 `WorkerConfig`。 | 是，新增 `CS_JAVA_ENGINE_SOOT`。 |
| `pkg/analyzer/javajdt/` | 当前 Java LSP analyzer。 | 否，保留 fallback。 |
| `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/` | SootUp Maven POC，当前 JSON 输出。 | 是，升级为 Java worker fat jar。 |
| `deployments/docker/worker-java/Dockerfile` | 当前 jdt.ls Java worker 镜像。 | 否，作为 fallback 镜像保留。 |
| `deployments/docker-compose.yml` | `worker-java-runtime` 服务定义。 | 是，切换到 SootUp 镜像和 env。 |

## 2. 当前数据流 / 调用链

```text
queue job
  -> Go worker 从 S3 下载 source zip 并解压到 rootDir
  -> worker.analyzerForJob()
  -> analyzer.Resolve(registry, "java", EngineFlags{JavaEngine: true})
  -> java-jdt analyzer fork jdt.ls
  -> Go worker writer 写 Neo4j
```

当前 Java production 路线仍依赖 jdt.ls。SootUp 只存在于 task POC 目录，未注册到 worker registry，也未输出 IR proto。

## 3. 当前实现机制

### 3.1 Go worker

- `cmd/worker/main.go` 显式注册 `javajdt.New(...)` 和 `rustanalyzer.New(...)`。
- `EngineFlags` 只有 `JavaEngine` 和 `RustEngine`。
- `Resolve` 对 Java 的特殊逻辑是 `CS_JAVA_ENGINE=true` 时选择 `java-jdt`，否则回到 treesitter `java` analyzer。

### 3.2 SootUp POC

- `SootUpPocCli` 只接受一个 JAR 路径参数。
- 使用 `ArchiveBasedAnalysisInputLocation` + `JavaView` 遍历 classes/methods/statements。
- 输出自定义 JSON DTO，不是 `proto/ir/v1/analysis.proto`。
- 已有逻辑能产出 package/class/method/field、inheritance、calls 和汇总 CFG。

### 3.3 Docker

- `worker-java-runtime` 当前构建 `deployments/docker/worker-java/Dockerfile`，镜像含 jdt.ls。
- compose env 当前为 `CS_JAVA_ENGINE=true`，没有 SootUp flag。

## 4. 已知问题

- jdt.ls 路线对 spring-core 的图谱覆盖不足，节点与边类型远低于 POC。
- POC 输出 JSON 无法直接被 Go worker writer 消费。
- POC 只支持 JAR 输入；production worker 的 rootDir 可能是源码目录。
- POC 的 `CFG` 不是 ADR-0004 canonical EdgeType，进入 IR 前必须映射到 `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH`。

## 5. 与本次需求相关的内容

- ADR-0004 已有 `CONTAINS`、`DEFINES`、`CALLS`、`IMPLEMENTS`、`EXTENDS`、`CFG_NEXT`、`ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`、`OVERRIDES`。
- `proto/ir/v1/analysis.proto` 是 Go 与 Java worker 的共同输出契约。
- Neo4j writer 已有对新 LSP 引擎的容错，但仍会拒绝强边自环和部分不合法 to-one 形态。

## 6. 上下游影响

### 6.1 上游依赖

- S3 下载和 source 解压仍由 Go worker 负责。
- Maven build 需要联网下载 SootUp/protobuf 插件依赖，Docker build 需要可用 Docker daemon。

### 6.2 下游影响

- Java job 默认输出更大 IR，Neo4j 写入耗时与图规模会增加。
- `java-jdt` 保留，`CS_JAVA_ENGINE_SOOT=false && CS_JAVA_ENGINE=true` 可回退到 LSP。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，SootUp POC 尚未接入 production worker。
- 主要缺口: Go shim analyzer、proto-emitting Java CLI、Docker 镜像与 compose flag。
- 后续设计重点: 严格维持 Go shim 架构，最小化 worker 基础设施改动，并保留 jdt.ls fallback。
