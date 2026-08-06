# Step 5: worker-joern 容器（Rust/C/C++/Python 一锅端）

> 用 Step 4 的 `cpg-to-ir.sc` 包出一个 production worker：基于 eclipse-temurin:21-jre + Joern v4 + cpg-to-ir.sc，
> 通过 Go shim subprocess 调度，支持 Rust / C / C++ / Python 四语言。

---

## 0. Why

v1.3 决策：Joern v4 Apache-2.0 替代 rust-analyzer / treesitter-c-cpp / treesitter-python，统一为单个多语言 worker 容器。
Step 4 已交付 `cpg-to-ir.sc`（CPG → ADR-0004 IR proto bytes），tokio fixture 实测 53K 节点 / 58K 边 / 6 类边跑通。

Step 5 把它包成 production container + Go shim，让 worker-rust-runtime（以及未来扩展的 c/cpp/python runtime）一键切换到 Joern 路线。

---

## 1. 架构（不要改）

```
worker (Go binary)
  └─ pkg/analyzer/router.go  (Resolve 选 analyzer)
       └─ pkg/analyzer/joern/  (新增)
            └─ exec.Command("joern", "--script", "/opt/cpg-to-ir.sc",
                            "--param", "cpgPath=<cpg.bin path>",
                            "--param", "outPath=<tmp proto file>",
                            "--param", "language=<rust|c|cpp|python>")
            前置：先用 rust2cpg / c2cpg / pysrc2cpg frontend 把 source 转 CPG
                 命令：joern-parse / rust2cpg / pysrc2cpg
            后置：读 outPath proto bytes，proto.Unmarshal 到 *irv1.AnalysisResult
       └─ writer.go 写 Neo4j（已存在）
```

**关键**：Joern Scala 脚本是 Step 4 交付的 `cpg-to-ir.sc`；这里只做 Docker 打包 + Go shim 调度。

---

## 2. 落地文件清单

### 新增

1. `pkg/analyzer/joern/analyzer.go`
   - 实现 `analyzer.Analyzer` 接口（参考 `pkg/analyzer/javasoot/analyzer.go`）
   - 入口 `Analyze(ctx, project) (*irv1.AnalysisResult, error)`
   - 内部步骤：
     1. 创建 tmp dir
     2. 按 language 选 frontend：
        - rust → `rust2cpg <source>` 生成 cpg.bin
        - c → `c2cpg.sh <source>` 生成 cpg.bin
        - cpp → `c2cpg.sh <source>`（同 c）
        - python → `pysrc2cpg <source>` 生成 cpg.bin
     3. 跑 `joern --script /opt/cpg-to-ir.sc --param cpgPath=<cpg.bin> --param outPath=<tmp/ir.bin> --param language=<lang>`
     4. 读 outPath bytes，`proto.Unmarshal` 成 AnalysisResult
     5. 设置 `result.AnalyzerVersion = "joern-v4-cpg-to-ir-v0.1"` 之类
   - 超时 60 分钟（CPG 大项目可能更久）
   - 配置 `JoernConfig{ JoernBin, ScriptPath, FrontendDir, HeapMax }`
     - 默认 JoernBin=/opt/joern/joern-cli/joern
     - 默认 ScriptPath=/opt/cpg-to-ir.sc
     - 默认 FrontendDir=/opt/joern/joern-cli（frontend 二进制都在此）
   - 注册：四个 analyzer key（`joern-rust` / `joern-c` / `joern-cpp` / `joern-python`），共享同一 JoernAnalyzer struct 实例，按 Language() 区分

2. `pkg/analyzer/joern/analyzer_test.go`
   - 单测 mock subprocess 验证 proto unmarshal
   - 集成测 build tag integration（需 joern fat install）

3. `deployments/docker/worker-joern/Dockerfile`
   - Stage 1 (go-builder)：golang:1.25.5-bookworm 编 worker binary
   - Stage 2 (runtime)：
     - 基底 eclipse-temurin:21-jre
     - 装 curl/git/ca-certificates
     - 下载 Joern v4.0.x release zip 到 /opt/joern（用最新 stable URL，建议 hard-code 一个已验证版本号）
     - 拷贝 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` 到 `/opt/cpg-to-ir.sc`
     - 拷贝 worker binary 到 /usr/local/bin/worker
     - ENV `PATH` 加 `/opt/joern/joern-cli:/opt/joern/joern-cli/bin`
   - CMD `["worker"]`

4. `deployments/docker/worker-joern/.dockerignore`（过滤 joern-install / fixtures / work / logs / workspace 等大目录）

### 修改

5. `pkg/analyzer/router.go`
   - 加 `EngineFlags.JoernEngine bool`（或更细：JoernRust / JoernC / JoernCpp / JoernPython 四 flag，但用 1 个统一 flag 更简单，按 projectLang 自动路由）
   - 在 Resolve：当 JoernEngine=true 且 lang 在 {rust, c, cpp, python} 时返回 joern-<lang> analyzer

6. `internal/config/config.go`
   - 加 `Worker.JoernEngine bool` 字段
   - 读 env `CS_JOERN_ENGINE`（默认 false）
   - 路由：当 LANGUAGE in {rust, c, cpp, python} 且 CS_JOERN_ENGINE=true 时启用 joern

7. `cmd/worker/main.go`
   - import + 注册 `joern` analyzer
   - 把 cfg.Worker.JoernEngine 传到 EngineFlags

8. `deployments/docker-compose.yml`
   - worker-rust-runtime 改：
     - `dockerfile` → `deployments/docker/worker-joern/Dockerfile`
     - `image` → `code-scalpel-worker-joern:latest`
     - env：`CS_RUST_ENGINE=false`（关 LSP）+ `CS_JOERN_ENGINE=true`
   - **不**新加 worker-c-runtime / worker-cpp-runtime / worker-python-runtime —— 同一个镜像，多个 container 跑（如有需要由 worker pool 控制）；Step 5 范围内只切 worker-rust-runtime

### 验证脚本

9. `agentic/tasks/202605271217-v1.3-step5-joern-container/04-verification.md`
   - tokio fixture 端到端（同 Step 4 但走 worker-joern 容器）
10. `agentic/tasks/202605271217-v1.3-step5-joern-container/05-delivery.md`
11. `agentic/tasks/202605271217-v1.3-step5-joern-container/commands.md`

---

## 3. ADR-0004 边映射（沿用 Step 4 cpg-to-ir.sc 已实现）

cpg-to-ir.sc 实测 tokio 输出：CONTAINS / DEFINES / REFERENCES / CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH。
Step 5 不改 mapping，**只做 packaging**。

---

## 4. 验证标准（必跑）

1. 单测：`go test ./pkg/analyzer/joern/...` 全绿
2. Docker 构建：`docker build -f deployments/docker/worker-joern/Dockerfile -t code-scalpel-worker-joern:latest .` 成功
3. 镜像内 self-test：`docker run --rm code-scalpel-worker-joern:latest bash -c 'joern --version'` 输出 v4.x
4. compose 配置检查：`docker compose -f deployments/docker-compose.yml config --quiet`
5. tokio fixture 端到端（worker-rust-runtime 走 worker-joern 镜像）：
   - 终态：jobs 表 status=success
   - Neo4j 边类型数 ≥ 5
   - Neo4j 节点数 > 30K
6. **不要**在 Step 5 跑 spring-core（Java 走 javasoot 不是 joern）

---

## 5. 关键约束（不能违反）

- **不动 cpg-to-ir.sc**：Step 4 已交付，本 Step 只 packaging
- **不要给 Joern 加多余 frontend 装载**：rust2cpg / c2cpg / pysrc2cpg 是 Joern 自带，安装 joern-cli zip 就有
- **保留 v1.2.1 rust-analyzer LSP 路线作 fallback**：CS_RUST_ENGINE=true 时启用，CS_JOERN_ENGINE 优先级更高
- **strong-edge self-loop / OUT_DEGREE_STRICT_ONE dedup 已由 cpg-to-ir.sc emit 阶段处理 + writer 端兜底**，不需要 worker-joern 再做
- **commit message 中文**（type(scope) 前缀保英文；技术名词不硬翻译）
- **文档新加坡中文**

---

## 6. 参考资料

| 资料 | 路径 |
|---|---|
| HANDOFF | `agentic/tasks/202605270615-v1.3-polyglot-workers/HANDOFF.md` |
| Step 4 实施 | `agentic/tasks/202605271112-v1.3-step4-joern/05-delivery.md` |
| Step 4 脚本 | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` |
| Step 4 测试脚本 | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir-test.sh` |
| W1 install.sh | `agentic/tasks/202605270615-w1-joern-benchmark/install.sh`（参考 Joern 下载链接） |
| Step 3 模板 | `pkg/analyzer/javasoot/analyzer.go`（Go shim 接口参考） |
| 现 Rust Dockerfile | `deployments/docker/worker-rust/Dockerfile` |
| docker-compose | `deployments/docker-compose.yml` worker-rust-runtime line 334-383 |

---

## 7. 实施完成后

1. 在 `agentic/tasks/202605271217-v1.3-step5-joern-container/` 写 01-05 + commands.md（参考 javasoot 风格）
2. **不要自己 commit**（codex sandbox 写不进 lock）—— Claude 端统一 cp 落 main + commit
3. codex-output.log 不要管，是工具自动产物
