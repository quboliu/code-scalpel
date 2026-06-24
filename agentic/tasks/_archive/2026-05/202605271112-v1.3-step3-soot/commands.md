# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... brief.md / HANDOFF.md / 02-mapping-to-adr.md / CLAUDE.md` | 读取必读 spec、v1.3 路线、SootUp 到 ADR 映射和工程纪律 | 成功 |
| 2 | `rg --files` / `rg -n "Analyzer|EngineFlags|worker-java-runtime|EdgeType"` | 定位 analyzer 接口、router、worker config、compose 和 proto/ADR 词表 | 成功 |
| 3 | `git status --short` | 确认工作树状态，避免覆盖用户改动 | 成功，发现既有未跟踪 `codex-output.log`，未触碰 |
| 4 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md` | 成功 |
| 5 | `apply_patch` | 新增 `pkg/analyzer/javasoot`、修改 router/config/worker 注册和测试 | 成功 |
| 6 | `mkdir -p ... && cp proto/ir/v1/analysis.proto .../src/main/proto/ir/v1/analysis.proto` | 将同源 proto 提供给 Java Maven 工程生成 stub | 成功 |
| 7 | `apply_patch` | 修改 SootUp POC Maven 工程、添加 `JavaWorkerMain`、保留旧 CLI 委托 | 成功 |
| 8 | `apply_patch` | 新增 SootUp worker Dockerfile、调整 docker-compose `worker-java-runtime` | 成功 |
| 9 | `gofmt -w pkg/analyzer/javasoot/*.go ...` | 格式化 Go 代码 | 失败：PATH 内没有 `gofmt` |
| 10 | `/usr/local/go/bin/gofmt -w pkg/analyzer/javasoot/*.go pkg/analyzer/router.go pkg/analyzer/router_test.go pkg/worker/router_test.go internal/config/config.go cmd/worker/main.go` | 用本机 Go 安装路径格式化 Go 代码 | 成功 |
| 11 | `/usr/local/go/bin/go test ./pkg/analyzer/javasoot/...` | 运行 SootUp shim 单测 | 成功 |
| 12 | `/usr/local/go/bin/go test ./pkg/analyzer ./pkg/worker` | 运行 analyzer router 和 worker resolver 单测 | 成功 |
| 13 | `mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package` | 构建 Java fat jar | 失败：host `javac` 11 不支持 `release version 21` |
| 14 | `java -version && javac -version` | 检查 host Java/Javac 版本 | 成功：OpenJDK/Javac 11.0.30 |
| 15 | `apply_patch` | 将 Maven compiler `release` 调整为 11，并把 Java 代码改为 Java 11 兼容写法 | 成功 |
| 16 | `mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package` | 重新构建 Java fat jar | 成功，产出 `target/sootup-worker.jar` |
| 17 | `SOOTUP_WORKER_JAR=agentic/.../target/sootup-worker.jar SOOTUP_WORKER_SOURCE=agentic/.../target/sootup-worker.jar /usr/local/go/bin/go test -tags integration ./pkg/analyzer/javasoot` | 用相对路径跑真实 fat jar integration | 失败：Go test package cwd 下 Java 找不到相对 jar |
| 18 | `SOOTUP_WORKER_JAR=/home/.../target/sootup-worker.jar SOOTUP_WORKER_SOURCE=/home/.../target/sootup-worker.jar /usr/local/go/bin/go test -tags integration ./pkg/analyzer/javasoot` | 用绝对路径跑真实 fat jar integration | 成功 |
| 19 | `docker compose -f deployments/docker-compose.yml config --quiet` | 验证 compose 配置合法 | 成功 |
| 20 | `docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .` | 构建 SootUp worker Docker 镜像 | 成功，首次下载 Maven/Docker 依赖后导出镜像 |
| 21 | `/usr/local/go/bin/go test ./pkg/analyzer/javasoot/... ./pkg/analyzer ./pkg/worker` | 收口运行 Go 单测 | 成功 |
| 22 | `docker run --rm code-scalpel-worker-java-soot:latest sh -lc 'java -jar /opt/sootup-worker.jar --source /opt/sootup-worker.jar --emit proto >/tmp/soot.pb && test -s /tmp/soot.pb'` | Docker runtime fat jar smoke，确认镜像内 jar 可执行并产出 proto | 成功，但首次暴露 protobuf 非法 UTF-16 警告 |
| 23 | `apply_patch` | 在 `JavaWorkerMain` 的 proto emit 边界清洗 node/edge/properties 字符串 | 成功 |
| 24 | `mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package` | 字符串清洗后重新构建 fat jar | 成功 |
| 25 | `SOOTUP_WORKER_JAR=/home/.../target/sootup-worker.jar SOOTUP_WORKER_SOURCE=/home/.../target/sootup-worker.jar /usr/local/go/bin/go test -count=1 -tags integration ./pkg/analyzer/javasoot` | 禁用 Go test cache，重新跑真实 fat jar integration | 成功，耗时 22.333s |
| 26 | `docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .` | 字符串清洗后重新构建 Docker 镜像 | 成功 |
| 27 | `docker run --rm code-scalpel-worker-java-soot:latest sh -lc 'java -jar /opt/sootup-worker.jar --source /opt/sootup-worker.jar --emit proto >/tmp/soot.pb && test -s /tmp/soot.pb'` | 重跑 Docker runtime smoke | 成功，未再出现 protobuf 非法 UTF-16 警告 |
| 28 | `/usr/local/go/bin/go test -count=1 ./pkg/analyzer/javasoot/... ./pkg/analyzer ./pkg/worker` | 最终 Go 单测收口 | 成功 |
| 29 | `docker compose -f deployments/docker-compose.yml config --quiet` | 最终 compose 配置收口 | 成功 |
| 30 | `find agentic -iname '*spring*' -o -iname '*spring-core*'` | 查找本仓库内可复用 spring-core fixture | 成功，仅找到 Joern benchmark 统计产物，未找到可直接上传的 fixture 源包 |
| 31 | `apply_patch` | 写入 `04-verification.md`、`05-delivery.md`、`commands.md` | 成功 |
