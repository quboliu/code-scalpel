# 03 方案设计

## 文档信息

- Task ID: 202605271112-v1.3-step3-soot
- 需求标题: Step 3：SootUp Java worker production 化
- 日期: 2026-05-27
- 负责人: Codex

## 1. 设计目标

- 用 Go shim fork Java fat jar，把 SootUp 变成 production analyzer。
- Java 子进程只输出 `AnalysisResult` proto bytes，不参与 queue/S3/Neo4j。
- 保留 LSP fallback，新增 flag 不破坏既有 Java worker 行为。
- Docker 镜像可从仓库内 Maven POC 工程构建 fat jar。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | Go shim + Java fat jar subprocess | 复用现有 worker 基础设施，改动集中，符合 brief。 | 需要处理 stdout/stderr、超时、proto 兼容。 | 是 |
| B | Java 全量 worker 直接接 PG/S3/Neo4j | Java 端单进程完整闭环。 | 重复实现基础设施客户端，偏离 brief，风险高。 | 否 |
| C | 把 SootUp 逻辑移植到 Go | 无 JVM 子进程。 | SootUp 是 JVM 工具链，不现实。 | 否 |

## 3. 最终方案

### 3.1 Go 侧

- 新增 `pkg/analyzer/javasoot`：
  - `SootupAnalyzer` 实现 `analyzer.Analyzer`。
  - 默认配置 `JarPath=/opt/sootup-worker.jar`、`JavaCmd=java`、`HeapMax=4G`、`Timeout=30m`。
  - 执行 `java -Xmx<heap> -jar <jar> --source <rootDir> --emit proto`。
  - stdout 读取 protobuf binary 后 `proto.Unmarshal` 到 `irv1.AnalysisResult`。
  - stderr 透传到 Go log，便于 worker 日志诊断。
- `EngineFlags` 新增 `JavaEngineSoot`，Java routing 优先级为 `JavaEngineSoot > JavaEngine > treesitter`。
- `WorkerConfig` 新增 `CS_JAVA_ENGINE_SOOT`。
- `cmd/worker/main.go` 注册 `java-sootup` 和原 `java-jdt`。

### 3.2 Java 侧

- 将 POC CLI 升级为 `JavaWorkerMain`：
  - 支持 `--source <path>` 和兼容旧单参数 jar 调用。
  - `--emit proto` 输出 protobuf binary；默认 `json` 保留 POC 可读输出。
  - 对 jar/class 目录/source 目录分别使用 SootUp input location；源码目录优先使用 `OTFCompileAnalysisInputLocation`。
  - 将 POC DTO 转成 `codescalpel.ir.v1.Analysis.AnalysisResult`。
  - `CFG` 改为 `EDGE_TYPE_CFG_NEXT`；第一阶段不启发式拆 true/false，避免制造无证据分支。
  - 添加签名驱动 `ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`；`OVERRIDES` 仅在可靠判定时输出。
  - emit 端按 edge key 去重，drop self-loop，并对 source 严格 to-one 边 keep-first。
- Maven：
  - 拷贝 `analysis.proto` 到 POC 工程 `src/main/proto/ir/v1/analysis.proto`。
  - 使用 protoc Java 生成 stub。
  - shade finalName 改为 `sootup-worker`，main class 改为 `JavaWorkerMain`。

### 3.3 Docker / compose

- 新增 `deployments/docker/worker-java-soot/Dockerfile`：
  - `java-builder`: Maven + Temurin 21，构建 SootUp fat jar。
  - `go-builder`: Go 1.25.5，构建 worker binary。
  - `runtime`: Temurin 21 JRE，安装 git/ca-certificates，复制 jar 与 worker。
- `worker-java-runtime` 切换：
  - dockerfile: `deployments/docker/worker-java-soot/Dockerfile`
  - image: `code-scalpel-worker-java-soot:latest`
  - env: `CS_JAVA_ENGINE=false`、`CS_JAVA_ENGINE_SOOT=true`

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `pkg/analyzer/javasoot` | Go shim analyzer 与测试。 |
| 代码 | `pkg/analyzer/router.go` / tests | 新增 SootUp flag 路由优先级。 |
| 代码 | `internal/config/config.go` / `cmd/worker/main.go` | 环境变量和注册。 |
| 代码 | SootUp POC Java 工程 | proto 输出、Maven 构建、main class。 |
| 部署 | `deployments/docker/worker-java-soot/` | 新 SootUp worker 镜像。 |
| 部署 | `deployments/docker-compose.yml` | Java runtime 切换到 SootUp。 |
| 文档 | task 目录 | 补验证、交付、命令记录。 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 无 HTTP/API 接口变更。
- 子进程接口新增约定：`--source <path> --emit proto`，stdout 为 `AnalysisResult` proto bytes。

### 5.2 数据结构变更

- 不修改 `analysis.proto`。
- Java stub 由同一 proto 文件生成，作为构建产物。

### 5.3 配置变更

- 新增环境变量 `CS_JAVA_ENGINE_SOOT`，默认 `false`。
- `CS_JAVA_ENGINE_SOOT=true` 时 Java job 使用 SootUp；否则按既有 `CS_JAVA_ENGINE` 选择 jdt.ls。

## 6. 兼容性影响

- 向后兼容: `java-jdt` 和 treesitter Java analyzer 保留。
- 前端兼容: 无前端变更。
- 数据兼容: 图谱仍写入同一 IR/Neo4j writer。
- 部署兼容: compose 默认切镜像；可通过 env 回退到旧 Dockerfile/image。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| IR 体积明显增大 | job 时长和 Neo4j 写入压力增加 | worker graph write concurrency 仍为 1，SootUp timeout 30m | job duration、worker memory、Neo4j write logs |
| Java compile/source 解析失败 | job 失败或输出低覆盖 | 支持 jar/class/source 多输入并记录 body_errors | stderr、worker error、edge type count |
| subprocess 卡死 | worker 线程被占用 | Go context timeout 30m，kill subprocess | worker job timeout、process exit error |
| Docker Maven 依赖下载失败 | 镜像无法构建 | 记录失败并保留 Maven 本地验证 | Docker build log |

## 8. 回滚方案

### 8.1 回滚条件

- SootUp worker 大量 Java job 失败。
- Neo4j 写入因图规模或边形态出现系统性失败。
- Docker 镜像无法稳定构建或启动。

### 8.2 回滚步骤

1. compose 中把 `worker-java-runtime` image/dockerfile 改回 `worker-java`。
2. 设置 `CS_JAVA_ENGINE_SOOT=false`。
3. 如需 LSP fallback，设置 `CS_JAVA_ENGINE=true`。
4. 重建/重启 `worker-java-runtime`。

### 8.3 回滚影响

- Java 图谱覆盖回到 v1.2.1 LSP 水平；已有成功写入图谱不需要 schema migration。

## 9. 验证方案

### 9.1 构建验证

- `go test ./pkg/analyzer/javasoot/...`
- `go test ./pkg/analyzer ./pkg/worker`
- `mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml package`
- `docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .`

### 9.2 测试验证

- Go 单测 mock subprocess，验证 stdout proto 可解析。
- Router 单测验证 SootUp 优先于 JDT。
- Java fat jar 用 POC fixture jar/source 冒烟，验证 proto 可被 Go 反序列化。

### 9.3 冒烟验证

- `docker compose --profile worker up worker-java-runtime` 或等价启动。
- 上传 spring-core 6.2.0，检查 jobs success 和 Neo4j edge type/node count。

### 9.4 监控观察点

- worker stderr 中的 SootUp body_errors。
- jobs status/duration。
- Neo4j `MATCH ()-[r]->() RETURN type(r), count(r)`。
- JVM memory 与 container OOM。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Step 3 SootUp Java worker production 化。
- 需补充事项: 完整 spring-core UI 上传验证若受本机服务状态限制，需在 04 说明替代验证与未闭环风险。
