# 04 部署与验证

## 文档信息

- Task ID: 202605271112-v1.3-step3-soot
- 需求标题: Step 3：SootUp Java worker production 化
- 日期: 2026-05-27
- 执行人: Codex
- 部署环境: 本机开发环境 + Docker local engine

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go 格式化 | `/usr/local/go/bin/gofmt -w ...` | 通过 | 系统 PATH 内无 `gofmt`，改用 `/usr/local/go/bin/gofmt`。 |
| Java host 版本检查 | `java -version && javac -version` | 通过 | host 为 OpenJDK 11.0.30。为兼容本机验证，Maven `release` 设为 11；Docker runtime 仍使用 Temurin 21 JRE。 |
| Java fat jar | `mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package` | 通过 | 首次按 `release=21` 在 host 失败，调整为 `release=11` 后通过；最终重新构建通过。 |
| Compose 配置 | `docker compose -f deployments/docker-compose.yml config --quiet` | 通过 | `worker-java-runtime` 可解析为 SootUp worker 镜像配置。 |
| Docker 镜像 | `docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .` | 通过 | 最终镜像成功导出为 `code-scalpel-worker-java-soot:latest`。 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go SootUp shim | `/usr/local/go/bin/go test -count=1 ./pkg/analyzer/javasoot/...` | 通过 | 覆盖 mock subprocess proto stdout 解析和错误 stdout。 |
| Analyzer router | `/usr/local/go/bin/go test -count=1 ./pkg/analyzer` | 通过 | 覆盖 `JavaEngineSoot > JavaEngine > treesitter` 优先级。 |
| Worker resolver | `/usr/local/go/bin/go test -count=1 ./pkg/worker` | 通过 | 覆盖 worker 层 engine flag 传递和 fallback。 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Go shim 调 Java fat jar | `SOOTUP_WORKER_JAR=<abs>/target/sootup-worker.jar SOOTUP_WORKER_SOURCE=<abs>/target/sootup-worker.jar /usr/local/go/bin/go test -count=1 -tags integration ./pkg/analyzer/javasoot` | 通过 | 实际 fork `java -jar`，stdout proto 可被 Go `proto.Unmarshal` 解析。 |
| 相对路径 jar | `SOOTUP_WORKER_JAR=agentic/.../target/sootup-worker.jar ... go test -tags integration ./pkg/analyzer/javasoot` | 失败，已解释 | Go test package cwd 不是仓库根，relative jar path 无法被 Java 找到；测试改用绝对路径。 |
| Docker runtime fat jar smoke | `docker run --rm code-scalpel-worker-java-soot:latest sh -lc 'java -jar /opt/sootup-worker.jar --source /opt/sootup-worker.jar --emit proto >/tmp/soot.pb && test -s /tmp/soot.pb'` | 通过 | 验证 runtime image 内 fat jar 可执行并产出非空 proto bytes。 |
| Proto string 合法性 | 同上 Docker runtime smoke | 通过 | 首次 smoke 暴露 protobuf 非法 UTF-16 警告；已在 Java emit 边界清洗 string，重建后警告消失。 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| `worker-java-runtime` 镜像构建 | 镜像包含 Go worker、Java 21 runtime、`/opt/sootup-worker.jar` | Docker build 成功，runtime smoke 成功 | 是 |
| Java worker 子进程协议 | `--source <path> --emit proto` stdout 仅为 proto bytes | Go integration 可解析；日志走 stderr | 是 |
| Router 选择 | `CS_JAVA_ENGINE_SOOT=true` 时 Java job 走 `java-sootup` | Go 单测覆盖并通过 | 是 |
| spring-core 6.2.0 Web 上传端到端 | job success，Neo4j 边类型数 >= 5，节点数 > 100,000，时长 < 5 分钟 | 未执行 | 否，见 6.3 |

## 5. 部署步骤记录

1. 构建 Java fat jar：`mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package`。
2. 构建 SootUp worker 镜像：`docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .`。
3. 校验 compose 配置：`docker compose -f deployments/docker-compose.yml config --quiet`。
4. 运行 runtime smoke：`docker run --rm code-scalpel-worker-java-soot:latest ...`。

## 6. 实际验证结果

### 6.1 成功项

- Go shim 能 fork Java fat jar 并解析 `AnalysisResult` proto。
- Router 和 worker resolver 已支持 `CS_JAVA_ENGINE_SOOT`，且优先级高于旧 `CS_JAVA_ENGINE`。
- Java fat jar 能从同一份 `analysis.proto` 生成 Java stub，并输出 protobuf binary。
- Docker 镜像能在 runtime stage 执行 `/opt/sootup-worker.jar`。
- Compose 配置解析通过，`worker-java-runtime` 已切到 SootUp worker 镜像。

### 6.2 失败项

- `gofmt -w ...` 失败：PATH 内没有 `gofmt`。已改用 `/usr/local/go/bin/gofmt`，后续通过。
- 首次 Maven build 失败：host `javac` 是 11，不支持 `release 21`。已改为 `release 11` 保证 host 可验证，Docker runtime 仍是 Java 21。
- 首次 Docker runtime smoke 出现 protobuf 非法 UTF-16 警告。已补 string 清洗并重建，重跑后通过且未再出现该警告。

### 6.3 无法验证项

- 原因: 未在本次 Codex 执行中启动完整 Web/PG/S3/Neo4j stack 并通过 Web 上传 spring-core 6.2.0，避免干扰本机已有服务状态；当前缺少确认可安全重建/重启整套服务的上下文。
- 风险: 尚未取得症状级证据证明 production queue 到 Neo4j 写入链路在 spring-core 上达到 brief 的节点数、边类型数和耗时目标。
- 替代验证: 已完成 fat jar 构建、Go shim integration、Docker image build、runtime proto smoke、compose config、router 单测。建议 Claude review 后在完整环境执行 spring-core Web 上传，并查询 jobs 表与 Neo4j edge/node count。

## 7. 验证证据

- Go 单测: `ok github.com/quboliu/code-scalpel/backend/pkg/analyzer/javasoot 0.004s`、`ok .../pkg/analyzer 0.002s`、`ok .../pkg/worker 0.019s`。
- Go integration: `ok github.com/quboliu/code-scalpel/backend/pkg/analyzer/javasoot 22.333s`。
- Maven: `BUILD SUCCESS`，产物 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/target/sootup-worker.jar`。
- Docker build: image `code-scalpel-worker-java-soot:latest` 成功导出。
- Docker runtime smoke: `docker run --rm ... test -s /tmp/soot.pb` exit code 0。
- Compose: `docker compose -f deployments/docker-compose.yml config --quiet` exit code 0。

## 8. 验证结论

- 是否满足上线前最小验证要求: 部分满足。代码级、构建级、镜像级、子进程协议级验证已通过；spring-core production 端到端验收未执行。
- 是否存在阻塞: 实施本身无阻塞；发布前必须补跑 spring-core Web 上传、jobs success、Neo4j edge/node count 与耗时验证。
