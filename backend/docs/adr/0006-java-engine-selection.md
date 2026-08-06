# ADR-0006：Java analyzer 引擎选型 — Eclipse JDT

- **状态**：superseded（2026-07-05 回填：v1.3 起生产默认 Java 引擎已切换为 SootUp，本 ADR 的 JDT/LSP 路线降级为回退开关，见「后记」）
- **日期**：2026-05-26（superseded 回填 2026-07-05）
- **决策范围**：v1.2 sprint Java analyzer 换语义引擎
- **依赖**：ADR-0001 词表 / ADR-0002 演进 / ADR-0003 矩阵（v0.3.0）/ ADR-0004 SHACL

---

## 后记（2026-07-05 回填：本决策已被部署事实取代）

本 ADR 选定的 JDT (jdt.ls) LSP 路线落地后，**v1.3 Step 3 已把生产默认 Java 引擎切换为 SootUp**（fat jar subprocess，向 stdout 写 IR proto bytes，Go worker 仍负责 PG queue / S3 / Neo4j）：

- **部署事实源**：`deployments/docker-compose.yml` 的 `worker-java-runtime` 服务——build `deployments/docker/worker-java-soot/Dockerfile`，镜像 `code-scalpel-worker-java-soot`；
- **代码**：`pkg/analyzer/javasoot`（生产默认）；`pkg/analyzer/javajdt`（本 ADR 路线，保留为回退，开关 `CS_JAVA_ENGINE_SOOT=false` + `CS_JAVA_ENGINE=true`）；
- **早期对比证据**：`agentic/tasks/202605270615-w1-sootup-poc/`；
- v1.3 切换决策发生在仓库拆分（2026-06-25）之前的原单体仓库，当时未单独立 ADR，也未回填本 ADR——此为本次回填的直接原因（2026-07-05 架构评审 D13）。

本 ADR 的候选评估矩阵与 LSP 集成方案仍具参考价值（回退路线仍在维护），但「Java 默认引擎 = JDT」不再是现行决策。

---

## 1. 背景

v1.1 P2.1 实测：当前 `pkg/analyzer/treesitter/java.go` 用 tree-sitter，仅产 4 NodeType + 1 EdgeType（CONTAINS）。Java 项目在 CS 上几乎不能做 callers / impact / data-flow 分析。

v1.2 sprint 主线之一：**换语义引擎补完 Java analyzer 能力**。需选定具体引擎。

## 2. 候选评估

### 2.1 候选清单

| 引擎 | 语言 | 类型 | 维护方 |
|---|---|---|---|
| **Eclipse JDT (jdt.ls)** | Java | Java IDE engine | Eclipse Foundation |
| JavaParser | Java | 纯 AST + 弱 binding | 社区 |
| Spoon | Java | 基于 javac，强 AST 操作 | 学术（INRIA）|
| javac 直接 | Java | JDK 内 lib | Oracle/OpenJDK |

### 2.2 评估矩阵

| 维度 | JDT (jdt.ls) | JavaParser | Spoon | javac 直接 |
|---|---|---|---|---|
| AST 解析 | ✅ | ✅ | ✅ | ✅ |
| 类型 binding | ✅ 完整 | ⚠️ 弱（不解析依赖 JAR）| ✅ | ✅ |
| 跨文件 / 跨包 | ✅ | ❌ | ✅ | ✅ |
| 跨依赖（third-party JAR）| ✅ | ⚠️ | ✅ | ✅ |
| 增量编译 / index | ✅ 原生 | ❌ | ⚠️ 基础 | ✅（jdk.compiler）|
| 错误恢复（incomplete code）| ✅ 强（IDE 必需）| ✅ | ⚠️ | ⚠️ |
| Generics / TYPE_PARAM | ✅ | ⚠️ | ✅ | ✅ |
| Lambda / closure | ✅ | ✅ | ✅ | ✅ |
| 集成方式 | LSP (jdt.ls) 或 batch process | Java lib | Java lib | Java lib |
| 集成复杂度（Go ↔ engine）| 中（LSP 协议成熟）| 中-低（写一个 Java CLI wrapper）| 中（需 Spoon Java code）| 高（Java VM in-process 难）|
| 二进制体积 | ~70-100 MB | ~3-5 MB | ~10 MB | 0 MB（JDK 自带）|
| 启动时间（首次）| 10-30s（含 index）| ~1s | ~3-5s | ~2s |
| 内存（运行时）| 300-800 MB / project | ~100 MB | 200-400 MB | 200-400 MB |
| 协议稳定性 | LSP 1.x 稳定 | Java API 稳定 | API 较稳定 | jdk.compiler API 稳定 |
| 生态成熟度 | ✅ IntelliJ/Eclipse 都基于此 | ✅ 广泛使用 | ⚠️ 学术多于工程 | ✅ JDK 自带 |
| 文档 / 社区支持 | ✅ jdt.ls 文档全 | ✅ | ⚠️ | ⚠️ JDK 内部 API 文档少 |
| Maven / Gradle 项目识别 | ✅ 原生 | ❌（需要外部解析）| ✅ | ❌ |

### 2.3 评估方法

各维度赋分（1=差，3=合格，5=优）：

| 维度（权重）| JDT | JavaParser | Spoon | javac |
|---|---|---|---|---|
| 类型解析能力（×3）| 5 | 2 | 5 | 5 |
| 集成复杂度（×2）| 4 | 5 | 4 | 2 |
| 维护成熟度（×2）| 5 | 5 | 3 | 4 |
| 跨依赖 / Maven 识别（×2）| 5 | 1 | 5 | 2 |
| 启动 / 内存开销（×1）| 2 | 5 | 4 | 4 |
| 错误恢复（×1）| 5 | 4 | 3 | 3 |
| **总分** | **41** | 28 | 38 | 30 |

### 2.4 关键 trade-off

- **JDT 启动慢 + 内存大** vs **能力完整 + 生态最成熟**
- **JavaParser 轻量** vs **没真 type binding（不解析 third-party JAR）**
- **Spoon 学术** vs **工程化弱、社区小**
- **javac 直接** 集成最难（Go ↔ Java VM in-process 是工程地雷）

## 3. 决策

**选 Eclipse JDT (jdt.ls)，通过 LSP 协议集成**。

### 3.1 选择理由

1. **能力最强**：完整类型 binding + 跨依赖 + 跨包 + Maven/Gradle 原生 → 能产 v1.1 词表中除 CFG 之外几乎所有 EdgeType（CALLS / IMPLEMENTS / EXTENDS / READS / WRITES / ACCEPTS / RETURNS / FIELD_OF_TYPE / TYPE_PARAM_OF / CONSTRAINS 等 22+ 项）
2. **生态最成熟**：IntelliJ、Eclipse 内核都是 JDT；LSP 协议有 ~10 年稳定历史
3. **错误恢复强**：IDE 必备特性 → 用户半成品 / 重构中的代码也能分析
4. **集成路径清晰**：LSP 协议 + Go LSP client 库（如 `go-lsp`）+ jdt.ls Docker 镜像
5. **资源开销可控**：池化 LSP 进程（按 ADR-0005 W7 配 项目级 advisory lock）+ 限 -Xmx

### 3.2 替代选项的拒绝理由

- **JavaParser**：弱 type binding，CALLS 等核心 EdgeType 拿不到，等同 tree-sitter 增强版，没解决根本问题
- **Spoon**：学术工具，工程化弱，社区规模太小
- **javac 直接**：Go ↔ Java VM in-process 复杂度过高，工程风险大

## 4. 集成方案

### 4.1 LSP 进程管理（按 03-design.md §4.1）

- 每个 v1.2 Worker 配 1 个 JDT 进程池
- 池大小：动态扩展，最小 1，最大 = CPU 核数 / 2
- 项目级独占 acquire：通过 ADR-0005 advisory lock 复用（保证一个项目不被两个 worker 并发分析）
- 超时：单次 LSP 请求 30s timeout；进程死锁 60s 后 kill + restart

### 4.2 LSP client 库

候选：
- `go-lsp` (github.com/sourcegraph/go-lsp) — 较稳，但只到 LSP 3.16
- `golang.org/x/tools/internal/lsp/protocol` — Google 维护，private 内部包，不能直接用
- 自己实现最小 LSP client — 工作量中等，但可控

**推荐**：直接用 `go.lsp.dev/protocol` (active 维护，public)。

### 4.3 LSP 请求映射 → 词表

| LSP 请求 | 拿到的信息 | 映射到 |
|---|---|---|
| `textDocument/documentSymbol` | 文件内 class / method / field 树 | NodeType: CLASS / INTERFACE / METHOD / FIELD |
| `textDocument/references` | 某 symbol 的所有引用位置 | EdgeType: REFERENCES |
| `textDocument/callHierarchy/incomingCalls` | 谁调用了某 method | EdgeType: CALLS |
| `textDocument/callHierarchy/outgoingCalls` | 某 method 调用了谁 | EdgeType: CALLS (反向)|
| `textDocument/typeHierarchy/supertypes` | 父类 / 实现的 interface | EdgeType: EXTENDS / IMPLEMENTS |
| `textDocument/typeHierarchy/subtypes` | 子类 | EdgeType: EXTENDS (反向) / IMPLEMENTS (反向)|
| `textDocument/definition` | 定义位置 | EdgeType: DEFINES（间接）|
| `workspace/symbol` | workspace 内全 symbol 搜索 | （辅助）|

详细映射在 W2 实施时按 LSP request 逐项写。

### 4.3 docker 集成

`deployments/docker-compose.yml` 改：

```yaml
worker:
  image: codescalpel-worker:v1.2
  # ↑ 新 image，包含 JDT
  volumes:
    - jdt_workspace_cache:/jdt-cache  # 持久化 JDT workspace index
  environment:
    - JDT_LS_HOME=/opt/jdt.ls
    - JAVA_OPTS=-Xmx768m
volumes:
  jdt_workspace_cache:
```

Worker 镜像 Dockerfile 加：
```dockerfile
RUN apt-get install -y openjdk-21-jre-headless
RUN curl -fsSL https://download.eclipse.org/jdtls/snapshots/jdt-language-server-latest.tar.gz | tar -xz -C /opt/jdt.ls
```

## 5. 上云部署架构（云产品视角）

> 强制约束：JDT 是重型有状态进程（70-100MB binary + 500MB-1GB RAM/项目）。
> 严禁直接装宿主机，必须容器化 + 按语言隔离 + 资源限额 + 池化。

### 5.1 容器镜像分层

```
cs-worker-base (Go binary + 通用依赖)
  └─ cs-worker-java (FROM cs-worker-base)
        + JRE 17+ (~200MB)
        + jdt-language-server (~80MB)
        + JDT workspace cache mount
```

镜像构建在 `deployments/docker/worker-java/Dockerfile`：

```dockerfile
FROM cs-worker-base:v1.2
RUN apt-get install -y --no-install-recommends openjdk-21-jre-headless && \
    rm -rf /var/lib/apt/lists/*
ARG JDT_LS_VERSION=1.40.0
RUN curl -fsSL https://download.eclipse.org/jdtls/milestones/${JDT_LS_VERSION}/jdt-language-server-${JDT_LS_VERSION}.tar.gz \
    | tar -xz -C /opt/jdt.ls
ENV JDT_LS_HOME=/opt/jdt.ls
ENV JAVA_OPTS="-Xmx768m -XX:MaxRAMPercentage=75"
```

镜像大小约 1.2 GB（vs Go-only 约 800 MB）。

### 5.2 K8s 路由（按 project.language）

Job queue → scheduler 按 `project.language=java` 路由到 `cs-worker-java` pod label：

```yaml
# cs-worker-java pod spec
apiVersion: apps/v1
kind: Deployment
metadata:
  name: cs-worker-java
  labels:
    cs-language: java
spec:
  replicas: 3
  template:
    spec:
      containers:
      - name: worker
        image: cs-worker-java:v1.2
        resources:
          requests:
            memory: "1Gi"
            cpu: "500m"
          limits:
            memory: "2Gi"  # JDT 池中 2-3 个项目共享
            cpu: "2"
        volumeMounts:
        - name: jdt-cache
          mountPath: /jdt-cache
      volumes:
      - name: jdt-cache
        persistentVolumeClaim:
          claimName: jdt-workspace-cache
```

Worker 端 dispatch：

```go
// pkg/worker/dispatcher.go (W14 实施)
func routeJob(job *Job) WorkerPodLabel {
    switch job.Project.Language {
    case "java":  return "cs-language=java"
    case "rust":  return "cs-language=rust"
    case "go":    return "cs-language=go"
    default:      return "cs-language=treesitter"
    }
}
```

### 5.3 LSP 进程池化（在 pod 内）

每个 worker pod 内运行 1 个 worker process，pin 1-3 个 JDT 进程（看 pod 资源限额）。Pod 内：

```text
worker pod (cs-worker-java)
├── worker process (Go)
├── JDT process 1  ← acquire project A (advisory lock)
├── JDT process 2  ← acquire project B
└── JDT process 3  ← idle / 可被 schedule
```

按 ADR-0005 advisory lock 保证一个 project 不被两个 worker pod 并发跑。Pod 内通过 LSP 进程池调度多项目分时复用。

### 5.4 水平扩展

| 信号 | 动作 |
|---|---|
| Java job queue 长度 > 阈值 | K8s HPA 扩 cs-worker-java replica count |
| Java job 平均 wall_clock > 阈值 | HPA + 监控告警 |
| JDT 进程 OOM | pod 自动重启；emit `codescalpel_worker_pod_oom_total` metric |

每语言独立 HPA 配置；Java / Rust / Go 互不干扰。

### 5.5 多语言 worker 隔离

| 隔离维度 | 实现 |
|---|---|
| 镜像 | cs-worker-{go,java,rust,treesitter} 各自 image |
| 资源限额 | 每 pod 独立 K8s requests/limits |
| 进程 | LSP 进程在 pod 内起，pod 崩溃不影响其它 pod |
| 数据 | JDT workspace cache 走 PV（项目级隔离） |
| Metric | `codescalpel_worker_*` 加 label `language` |

### 5.6 故障恢复

| 故障 | 恢复 |
|---|---|
| JDT 进程崩 | pod 内 worker 检测 → 重启 LSP 进程 → 当前 job fallback to tree-sitter |
| Pod OOM kill | K8s 自动重启 + job 重新入队 |
| Pod 长期不健康 | K8s readinessProbe / livenessProbe 触发 reschedule |
| 整个 cs-worker-java deployment 挂 | 路由层降级所有 java job 到 cs-worker-treesitter pod |

### 5.7 dev / spike 环境

dev 环境用 `docker compose -f deployments/docker-compose.java.yml`：

```yaml
services:
  cs-worker-java:
    image: cs-worker-java:v1.2-dev
    deploy:
      resources:
        limits:
          memory: 2g
    volumes:
      - jdt-cache:/jdt-cache
      - ./:/workspace
```

W1 spike 也走此路径，**与生产架构 1:1 对应**。

## 6. 风险 + 缓解

| 风险 | 缓解 |
|---|---|
| JDT 启动慢 | 持久化 workspace cache；预热进程 |
| 内存爆 | 限 -Xmx；监控 OOMKill；池化分时复用 |
| LSP 协议升级 | 锁版本（jdt-language-server-1.x.x）|
| LSP timeout / 卡死 | 30s 请求 timeout + 60s 进程 kill + tree-sitter fallback |
| Maven / Gradle 依赖解析失败 | log warning + 降级到无依赖模式（只分析项目内 source）|
| 多 module（multi-module Maven）| JDT workspace 加载 each module 为 root |

## 7. 替代方案 / 退路

如果 v1.2 W6 实施发现 JDT 路径有重大问题（性能、稳定、Go ↔ LSP 集成）：

**退路 A**：降级到 Spoon — 工程化稍弱但能力相当
**退路 B**：暂停 Java 引擎切换，先做 Rust（W7+）→ Java 重新评估
**退路 C**：彻底放弃换引擎，文档定位"Java 仅结构索引"

## 8. 验收 + 实施路径

| 时机 | 项 |
|---|---|
| W1 spike | 起 jdt.ls 进程 + Go 通过 LSP 拿到 Sample.java 的 class 列表 |
| W2-W6 实施 | 见 v1.2 sprint kickoff 03-design.md §2 |
| W6 末 | spring-boot-demo 跑通；CALLS ≥ 100 / IMPLEMENTS ≥ 5 / EXTENDS ≥ 5 |

## 9. 参考

- Eclipse JDT.LS: https://github.com/eclipse/eclipse.jdt.ls
- LSP 协议: https://microsoft.github.io/language-server-protocol/
- `go.lsp.dev/protocol`: https://pkg.go.dev/go.lsp.dev/protocol
- ADR-0001 词表 / ADR-0003 矩阵（Java 列 v0.3.0 实测基线）
