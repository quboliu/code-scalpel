# Step 3: SootUp Java worker production 化

> 把 W1 Track A POC（`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/`）升级为
> 跑得通 PG queue + S3 + IR proto + Neo4j 写入的 production Java worker。
> 实施 agent 必读这份 brief + HANDOFF.md + 02-mapping-to-adr.md，再动手。

---

## 0. Why

v1.2.1 jdt.ls LSP Java analyzer 跑 spring-core 只出 3 类边（CONTAINS / DEFINES / 部分 CALLS），节点 19K。
W1 Track A SootUp POC 实测 spring-core 同 fixture 2.79s 出 **6 类边 / 241K 节点 / 241K 边**。

Step 3 把 POC 集成进 worker，让 worker-java-runtime 默认走 SootUp。LSP 路线作 fallback 保留。

---

## 1. 架构（不要改）

```
worker (Go binary)
  └─ pkg/analyzer/router.go  (Resolve 选 analyzer)
       └─ pkg/analyzer/javasoot/   (新增)
            └─ exec.Command("java", "-jar", "/opt/sootup-worker.jar",
                            "--source", <path>, "--emit", "proto")
                 ↓ stdout: marshalled irv1.AnalysisResult bytes
                 ↓ stderr: SootUp 日志
            └─ proto.Unmarshal(stdout) → *irv1.AnalysisResult
            └─ return to worker shim
       └─ writer.go 写 Neo4j（已存在）
```

**关键**：Java 进程只做"分析 + 输出 proto bytes"。PG queue / S3 / Neo4j 这些**完全不动 Java 端**，复用现有 Go shim。

---

## 2. 落地文件清单

### 新增

1. `pkg/analyzer/javasoot/analyzer.go`
   - 实现 `analyzer.Analyzer` 接口（参考 `pkg/analyzer/javajdt/analyzer.go` 同接口）
   - 入口 `Analyze(ctx, project) (*irv1.AnalysisResult, error)`
   - 内部：fork java -jar /opt/sootup-worker.jar，超时 30 分钟，stderr 接日志
   - 配置：`SootUpConfig{ JarPath, JavaCmd, HeapMax }`，默认 jar=/opt/sootup-worker.jar / java=java / heap=4G
   - 在 worker 启动注册 `registry.Register("java-sootup", &SootupAnalyzer{...})`

2. `pkg/analyzer/javasoot/analyzer_test.go`
   - 单测：mock subprocess 验证 stdout proto 解析
   - 集成测：在 CI 跳过（需 fat jar），但保留 build tag `//go:build integration`

3. `cmd/sootup-worker/` 是空的占位 —— Java fat jar 放在 SootUp Maven 工程里，**不在 Go 仓库**。fat jar 由 Dockerfile builder stage 现场 mvn 编译。

4. `deployments/docker/worker-java-soot/Dockerfile`
   - Stage 1 (java-builder)：maven:3.9-eclipse-temurin-21 + 拷 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/` → `mvn package` 产 fat jar
   - Stage 2 (go-builder)：golang:1.25.5-bookworm 编译 worker binary
   - Stage 3 (runtime)：eclipse-temurin:21-jre + 装 git/ca-certificates + 拷贝 fat jar 到 `/opt/sootup-worker.jar` + worker binary 到 `/usr/local/bin/worker`
   - CMD `["worker"]`

5. `deployments/docker/worker-java-soot/.dockerignore`（可选；过滤 Joern install 等大文件）

### 修改

6. `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/SootUpPocCli.java`
   - 重命名为 `JavaWorkerMain.java`（同 package）；保留旧 CLI 入口逻辑作 fallback
   - 加 `--emit proto` flag（默认 json 兼容 POC）
   - emit proto bytes：用 protoc-gen-java 生成 `analysis.pb` Java stub
     - 选项 A：在 POC pom.xml 加 protobuf-maven-plugin + 拷贝 `proto/ir/v1/analysis.proto` 进 src/main/proto
     - 选项 B：手写 minimal hand-rolled Java POJO + 序列化（更可控但工作量大）—— 优先 A
   - SootUp scan → 转 AnalysisResult proto → `result.writeTo(System.out)`
   - 注意：保留 POC 已有的 CONTAINS / DEFINES / CALLS / IMPLEMENTS / EXTENDS / CFG 提取逻辑

7. `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml`
   - 加 `protobuf-maven-plugin`（com.github.os72:protoc-jar-maven-plugin 或 com.google.protobuf:protoc）
   - 加 dep `com.google.protobuf:protobuf-java`
   - 调整 finalName 为 `sootup-worker`（Dockerfile 复制时用此名）

8. `pkg/analyzer/router.go`
   - 加 `EngineFlags.JavaEngineSoot bool`
   - `Resolve` 优先级：JavaEngineSoot > JavaEngine > 默认（treesitter）
   - LSP `javajdt` 作 fallback 不删

9. `cmd/worker/main.go`（或 worker 启动入口）
   - 读 env `CS_JAVA_ENGINE_SOOT`（默认 false），传到 `EngineFlags.JavaEngineSoot`
   - 注册 `javasoot` analyzer

10. `deployments/docker-compose.yml` worker-java-runtime（line ~280）
    - `build.dockerfile` 改 `deployments/docker/worker-java-soot/Dockerfile`
    - `image` 改 `code-scalpel-worker-java-soot:latest`
    - env：`CS_JAVA_ENGINE=false` + `CS_JAVA_ENGINE_SOOT=true`

11. `agentic/tasks/202605271112-v1.3-step3-soot/04-verification.md` + `05-delivery.md`
    - 04 记录构建 / spring-core fixture 端到端结果
    - 05 闭环说明

12. `agentic/tasks/202605271112-v1.3-step3-soot/commands.md`
    - 记录 mvn / docker build / docker compose / 测试调用

---

## 3. ADR-0004 边映射（直接对应 02-mapping-to-adr.md）

**必产**（最少 5 类）：
- CONTAINS（package→class、class→method）
- DEFINES（type→method、type→field）
- CALLS（method→method）
- IMPLEMENTS（class→interface）
- EXTENDS（class→class、interface→interface）

**建议加**（POC 已有 CFG 折叠，正式 worker 要拆）：
- CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH（用 JIfStmt / JSwitchStmt 拆）
- ACCEPTS（method→ParamType）
- RETURNS（method→ResultType）

**v1.1.3 新增**：
- OVERRIDES（method→parent method）—— Java @Override

---

## 4. 验证标准（必跑）

1. 单测：`go test ./pkg/analyzer/javasoot/...` 全绿
2. 构建：`docker build -f deployments/docker/worker-java-soot/Dockerfile -t code-scalpel-worker-java-soot:latest .` 成功
3. spring-core fixture 端到端：
   - 触发：`docker compose --profile worker up worker-java-runtime`，然后从 Web 上传 spring-core 6.2.0
   - 终态：jobs 表 status=success
   - Neo4j：`MATCH ()-[r]->() RETURN type(r), count(r)` 边类型数 ≥ 5
   - Neo4j：节点数 > 100,000（vs LSP 路线 19K）
   - 时长：< 5 分钟（POC 单跑 2.79s，加上 worker shim + S3 下载 + Neo4j 写应在 3-5 min）

---

## 5. 关键约束（不能违反）

- **proto 重生成走 `--go_out=/tmp/...` 再 cp 回**：直接 `--go_out=.` 写错位置（已是历史踩坑）
- **新加 EdgeType / NodeType 必须先过 ADR-0004**：v1.1.3 已含 OVERRIDES（33 类），不要随意加新边
- **OUT_DEGREE_STRICT_ONE 边写多个目标会 panic**：DEFINES / IMPLEMENTS / EXTENDS / OVERRIDES 等 to-one 边在 source 相同时只能 1 个 target；POC emit 阶段做 dedup keep-first
- **strong-edge self-loop 必须 drop**：IMPLEMENTS 等强边自环 writer 会拒；emit 阶段就过滤
- **commit message 中文**（type(scope) 前缀保英文；技术名词不硬翻译）
- **文档新加坡中文**
- **worktree 必须仓库父目录**，不要在仓库内创建

---

## 6. 参考资料（实施前必读）

| 资料 | 路径 | 说明 |
|---|---|---|
| HANDOFF | `agentic/tasks/202605270615-v1.3-polyglot-workers/HANDOFF.md` | v1.3 整体路线 |
| ADR 词表 | `docs/adr/0004-vocabulary-domain-range.yaml` | v1.1.3 33 类边 |
| Proto 定义 | `proto/ir/v1/analysis.proto` | EDGE_TYPE_OVERRIDES = 33 |
| POC 工程 | `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/` | Track A 起点 |
| POC 结果 | `agentic/tasks/202605270615-w1-sootup-poc/01-results.md` | spring-core 2.79s 实测 |
| ADR mapping | `agentic/tasks/202605270615-w1-sootup-poc/02-mapping-to-adr.md` | SootUp→ADR 映射 |
| 现 LSP analyzer | `pkg/analyzer/javajdt/analyzer.go` | 接口参考 |
| 现 Dockerfile | `deployments/docker/worker-java/Dockerfile` | 改造起点 |
| compose | `deployments/docker-compose.yml` line 280-331 | worker-java-runtime |

---

## 7. 实施完成后

1. 在 task 目录 `agentic/tasks/202605271112-v1.3-step3-soot/` 写 `04-verification.md` + `05-delivery.md`
2. 在 commands.md 记录所有 mvn / docker / go test 命令
3. **不要自己 commit**（codex sandbox 写不进 .git/worktrees lock）—— Claude 端拿到改动后统一 commit
