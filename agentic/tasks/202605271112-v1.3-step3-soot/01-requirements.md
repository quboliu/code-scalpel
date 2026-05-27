# 01 需求分析

## 文档信息

- Task ID: 202605271112-v1.3-step3-soot
- 需求标题: Step 3：SootUp Java worker production 化
- 日期: 2026-05-27
- 负责人: Codex
- 关联需求/工单: v1.3 polyglot worker sprint Step 3

## 1. 需求背景

v1.2.1 Java worker 通过 jdt.ls LSP 路线产出 Java 图谱，但 spring-core fixture 只稳定得到少量边类型与约 19K 节点。W1 Track A SootUp POC 已证明同类 fixture 可在数秒级产出 CONTAINS、DEFINES、CALLS、IMPLEMENTS、EXTENDS、CFG 等更完整图谱。Step 3 要把该 POC 接入 production worker 链路。

## 2. 目标与非目标

### 2.1 目标

- 新增 Go shim analyzer `java-sootup`，由现有 worker 在 Java job 中 fork Java fat jar。
- Java fat jar 只执行本地 source/classpath 分析，并把 `irv1.AnalysisResult` proto bytes 写到 stdout。
- 复用现有 Go worker 的 PG queue、S3 下载、Neo4j writer，不在 Java 端重复实现基础设施客户端。
- docker-compose 的 `worker-java-runtime` 默认切到 SootUp 镜像与 `CS_JAVA_ENGINE_SOOT=true`。
- 保留 jdt.ls `java-jdt` 作为 fallback，不删除旧路线。

### 2.2 非目标

- 不新增或修改 ADR-0004 词表。
- 不改 PG queue、S3、Neo4j writer 数据流。
- 不在 Java 端直接连接数据库、对象存储或 Neo4j。
- 不在本任务处理 Step 4-6 的 Joern / TypeScript worker。

## 3. 输入与输出

### 3.1 输入

- 用户输入: `brief.md`、v1.3 HANDOFF、SootUp→ADR 映射表、CLAUDE/AGENTS 工程纪律。
- 系统输入: worker 解压后的 Java project root、SootUp fat jar、`proto/ir/v1/analysis.proto`。
- 依赖输入: SootUp 2.0.0、protobuf-java、Maven shade/protoc 生成工具链、Java 21 runtime。

### 3.2 输出

- Go analyzer 输出: `*irv1.AnalysisResult`。
- Java subprocess 输出: stdout 为 protobuf binary，stderr 为日志/诊断。
- 部署输出: `code-scalpel-worker-java-soot:latest` worker 镜像。
- 文档输出: `04-verification.md`、`05-delivery.md`、`commands.md`。

## 4. 影响范围

| 范围 | 说明 |
| --- | --- |
| Go analyzer | 新增 `pkg/analyzer/javasoot`，调整 router 和 worker 启动注册。 |
| 配置 | 新增 `CS_JAVA_ENGINE_SOOT`，优先级高于 `CS_JAVA_ENGINE`。 |
| Java POC | 升级 Maven 工程，新增 proto 生成和 `JavaWorkerMain`。 |
| Docker | 新增 SootUp worker 镜像，并切换 `worker-java-runtime` compose 配置。 |
| 图谱输出 | Java job 默认从 LSP 路线切到 SootUp 路线。 |

## 5. 约束条件

- 架构必须遵守 Go shim + Java fat jar subprocess。
- Java subprocess stdout 只能输出 proto bytes；日志写 stderr。
- 新边类型必须已在 ADR-0004；本任务不新增 EdgeType/NodeType。
- `DEFINES`、`IMPLEMENTS`、`EXTENDS`、`OVERRIDES` 等 source 严格 to-one 风险边要在 emit 端去重/过滤自环。
- Docker 构建后需注意本机 build cache 资源约束，不执行会删卷的 prune。
- 用户明确要求不执行 git commit，改动保留在 working tree。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| SootUp 对源码目录的支持与 JAR POC 不完全一致 | production job 可能拿不到与 POC 同等图谱 | 中 | 支持 jar/class 目录/源码目录输入；源码目录用 OTFCompileAnalysisInputLocation。 |
| protobuf Java stub 与 Go proto 不一致 | Go shim 无法 Unmarshal | 低 | Java 工程直接拷贝同一份 `analysis.proto` 并由 Maven 生成。 |
| stdout 混入日志 | Go 反序列化失败 | 中 | Java 日志全部写 stderr；JSON 兼容模式才写 stdout 文本。 |
| Docker build 下载 Maven 依赖耗时或失败 | 无法本地完成镜像验证 | 中 | 记录失败命令和原因；至少跑 Maven/Go 单测。 |
| 端到端 spring-core 需 UI/现有 stack | 本地自动化验证可能不完整 | 中 | 如无法触发完整上传链路，在 04 记录阻塞与替代验证。 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Go shim 单测 | `go test ./pkg/analyzer/javasoot/...` 通过。 |
| AC-2 | Java worker fat jar | `mvn package` 通过，fat jar main class 可执行。 |
| AC-3 | Docker 镜像 | `docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .` 成功或明确记录环境阻塞。 |
| AC-4 | Router 行为 | `CS_JAVA_ENGINE_SOOT` 优先选择 `java-sootup`，`CS_JAVA_ENGINE` 仍可选择 `java-jdt` fallback。 |
| AC-5 | 端到端目标 | spring-core job success、Neo4j 边类型数 ≥ 5、节点数 > 100K、时长 < 5 分钟；若本地无法完整执行，记录未验证项和替代证据。 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，brief 已明确架构与改动边界。
- 是否存在阻塞: 暂无；完整 UI 端到端验证可能受本机 stack 状态影响。
