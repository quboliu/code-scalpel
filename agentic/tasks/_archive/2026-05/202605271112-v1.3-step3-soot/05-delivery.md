# 05 交付总结与闭环

## 文档信息

- Task ID: 202605271112-v1.3-step3-soot
- 需求标题: Step 3：SootUp Java worker production 化
- 日期: 2026-05-27
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 Go analyzer `pkg/analyzer/javasoot`，按 brief 架构 fork Java fat jar 子进程并解析 stdout protobuf。
- 新增 `CS_JAVA_ENGINE_SOOT`，Java routing 优先级调整为 `SootUp > JDT LSP > treesitter`。
- 将 SootUp POC Maven 工程升级为可构建 production fat jar 的 Java worker main。
- 新增 SootUp Java worker Dockerfile，并把 compose 的 `worker-java-runtime` 默认切到 SootUp 镜像。
- 补齐本任务的需求、现状、设计、验证、交付和命令记录。

### 2. 为什么这么改

- brief 要求 Java 端只做分析和 proto bytes 输出，PG queue、S3、Neo4j 全部复用现有 Go worker。
- SootUp 已在 W1 POC 中证明比 v1.2.1 jdt.ls 路线有更高覆盖，本任务把该能力接入 production worker，不重写基础设施链路。
- 保留 `java-jdt` fallback 可降低切换风险，便于线上灰度和回滚。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/analyzer/javasoot/analyzer.go` | 新增 | Go shim analyzer，负责 fork Java fat jar、超时、stderr 日志和 proto unmarshal。 |
| `pkg/analyzer/javasoot/analyzer_test.go` | 新增 | mock subprocess 单测。 |
| `pkg/analyzer/javasoot/integration_test.go` | 新增 | `integration` build tag 的真实 fat jar 集成测试。 |
| `pkg/analyzer/router.go` | 修改 | 新增 `JavaEngineSoot` flag 和 Java analyzer 优先级。 |
| `pkg/analyzer/router_test.go` | 修改 | 覆盖 SootUp 优先级和 fallback。 |
| `pkg/worker/router_test.go` | 修改 | 覆盖 worker resolver 的 SootUp 路径。 |
| `internal/config/config.go` | 修改 | 新增 `CS_JAVA_ENGINE_SOOT` 配置。 |
| `cmd/worker/main.go` | 修改 | 注册 `java-sootup` analyzer 并传递 engine flag。 |
| `cmd/sootup-worker/README.md` | 新增 | 说明该目录仅为 Go 侧占位，fat jar 由 Maven 工程构建。 |
| `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml` | 修改 | 加 protobuf Java、protoc、shade main class 与 finalName。 |
| `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` | 新增 | SootUp production worker main，支持 `--emit proto/json`。 |
| `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/SootUpPocCli.java` | 修改 | 旧入口委托到 `JavaWorkerMain`。 |
| `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/proto/ir/v1/analysis.proto` | 新增 | Java stub 使用的同源 proto。 |
| `deployments/docker/worker-java-soot/Dockerfile` | 新增 | 三阶段构建 Java fat jar、Go worker 和 Java 21 runtime image。 |
| `deployments/docker-compose.yml` | 修改 | `worker-java-runtime` 默认切到 SootUp worker image/env。 |
| `agentic/tasks/202605271112-v1.3-step3-soot/*.md` | 新增 | 任务分析、设计、验证、交付、命令记录。 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 有。
- 详情: 新增 `CS_JAVA_ENGINE_SOOT`，默认 `false`；compose 中 `worker-java-runtime` 设置为 `true`，并把旧 `CS_JAVA_ENGINE` 设为 `false`。

#### 4.2 接口变更

- 是否有: 有，限内部子进程接口。
- 详情: Java fat jar 支持 `--source <path> --emit proto`，stdout 为 `irv1.AnalysisResult` protobuf binary，stderr 为日志。无 HTTP/API 变更。

#### 4.3 数据变更

- 是否有: 无 schema 变更。
- 详情: 不修改 `analysis.proto`、ADR-0004、数据库 schema 或 Neo4j writer；仅用已有 NodeType/EdgeType 输出更完整 Java 图谱。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要。`worker-java-runtime` 默认路线从 JDT LSP 切到 SootUp，属于生产行为切换。

#### 5.2 回滚方式

- 设置 `CS_JAVA_ENGINE_SOOT=false`。
- 如需回旧 JDT LSP，设置 `CS_JAVA_ENGINE=true` 并把 compose image/dockerfile 切回旧 Java worker。
- 重新构建并重启 `worker-java-runtime`。已有图谱数据不需要 schema migration。

### 6. 已知限制

- 本次未完成 spring-core 6.2.0 的 Web 上传端到端验收，尚无 jobs 表成功状态、Neo4j 节点数/边类型数和总耗时的一手证据。
- Maven `release` 设为 11 是为了兼容本机 OpenJDK 11 验证；Docker builder/runtime 仍使用 Java 21 镜像。
- Java worker 对 `OVERRIDES` 采用保守策略：仅在 `@Override` annotation 且当前分析集合内可匹配父方法时输出。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| Go shim + Java fat jar subprocess 架构 | 是 | Java 不接 PG/S3/Neo4j，只输出 proto bytes。 |
| `pkg/analyzer/javasoot` | 是 | 已实现 analyzer、默认配置、timeout、stderr、proto unmarshal。 |
| `java-sootup` 注册与路由 | 是 | 已接入 `cmd/worker`、config、router、worker tests。 |
| Java POC 升级 fat jar | 是 | Maven shade 产出 `sootup-worker.jar`，main class 为 `JavaWorkerMain`。 |
| Docker SootUp worker 镜像 | 是 | Docker build 和 runtime smoke 通过。 |
| Compose 默认切 SootUp | 是 | `worker-java-runtime` 已使用新 Dockerfile/image/env。 |
| spring-core production 端到端 | 未完成 | 未启动完整 Web/PG/S3/Neo4j stack 执行上传验收。 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 Go shim 单测 | 满足 | `go test -count=1 ./pkg/analyzer/javasoot/...` 通过。 |
| AC-2 Java worker fat jar | 满足 | `mvn ... -DskipTests package` 通过并产出 `target/sootup-worker.jar`。 |
| AC-3 Docker 镜像 | 满足 | `docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .` 通过。 |
| AC-4 Router 行为 | 满足 | `go test -count=1 ./pkg/analyzer ./pkg/worker` 通过。 |
| AC-5 spring-core 端到端目标 | 未满足 | 未执行 Web 上传、jobs/Neo4j 查询和耗时测量。 |

### 9. 验证证据汇总

- Go tests: `pkg/analyzer/javasoot`、`pkg/analyzer`、`pkg/worker` 全部通过。
- Java build: Maven `BUILD SUCCESS`。
- Integration: 真实 fat jar integration test 通过，耗时 22.333s。
- Docker: image build 通过；runtime fat jar smoke exit code 0。
- Compose: `config --quiet` 通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| spring-core 端到端未跑 | 缺少 production queue/S3/Neo4j 写入链路的一手症状级证据 | 是 | Claude review 后在完整环境启动 stack，从 Web 上传 spring-core 6.2.0，并查询 jobs 与 Neo4j。 |
| SootUp 输出规模可能显著大于 LSP | 可能增加 worker memory、job duration、Neo4j 写入压力 | 不阻塞 review | 灰度开启，观察 job duration、container RSS、Neo4j write latency。 |
| shade plugin module-info/overlap warnings | 目前不影响 fat jar 运行 | 不阻塞 | 若后续出现运行时类冲突，再按 dependency tree 精细排除。 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 暂不建议直接全量发布；建议先完成 spring-core 端到端验收。
- 发布条件: jobs status=success、Neo4j 边类型数 >= 5、节点数 > 100,000、总耗时 < 5 分钟，且 worker 无 OOM。
- 灰度建议: 先只启一个 `worker-java-runtime` 实例处理 fixture/小仓库，再扩大到真实 Java 仓库。
- 监控观察点: worker stderr、job duration、container memory、Neo4j edge type count、Neo4j write errors。

### 12. 后续待办

- 在完整 stack 上执行 spring-core 6.2.0 Web 上传端到端验收。
- 查询 jobs 表状态和 Neo4j `MATCH ()-[r]->() RETURN type(r), count(r)`。
- 查询 Neo4j 节点总数并记录实际耗时。

### 13. 最终结论

- 本次任务是否闭环: 实施、构建、子进程协议、镜像和配置层面已闭环；production spring-core 端到端验收未闭环。
- 如未闭环，阻塞点: 当前 Codex 执行未安全接管完整 Web/PG/S3/Neo4j stack，需 Claude 或人工在目标环境补跑端到端验证。
