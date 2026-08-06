# v1.3 polyglot worker sprint — 压缩后恢复入口

> 用户暂停 + 准备压缩上下文。这份文档是压缩后立刻继续 Step 3-6 的唯一入口。
> 不要省略读这份文档；这里有所有决策依据。

## 一句话现状

v1.2.1 LSP 路线已 land 但只能出 3-4 类边；v1.3 决策走 **polyglot worker 混合路线**：

```
Go     → go/types + go/ssa + go/callgraph（已 land，19 类边）
Java   → SootUp v2.0.0（JVM worker，POC 实测 2.79s / 6 类边 / 241K edges）
Rust   → Joern v4 rust2cpg（JVM worker，跑通 tokio 107K edges）
C/C++  → Joern v4 c2cpg.sh（JVM worker，不需 compile_commands.json）
Python → Joern v4 pysrc2cpg（JVM worker）
TS     → TypeScript Compiler API（Node worker）
```

3 个 worker toolchain（SootUp JVM / Joern JVM / TS Node）替代 6 个的方案。所有 OSS（SootUp LGPL-2.1 / Joern Apache-2.0 / TS Apache-2.0 / Go BSD）。

完整决策见：[`agentic/tasks/202605270615-w1-joern-benchmark/03-decision.md`](../202605270615-w1-joern-benchmark/03-decision.md)

## Step 3-6 顺序执行计划

### Step 3: SootUp Java worker production 化（~2-3h）

**目标**：从 Track A POC 升级到接 PG queue / S3 / IR proto / Neo4j 写入的 production worker。

**起点资料**：
- POC 工程：`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/`（Maven，含 SootUpPocCli.java）
- POC 实测：`01-results.md`（spring-core 2.79s / 6 类边 / 241,750 边 / Java 21 矩阵）
- ADR 映射：`02-mapping-to-adr.md`（CONTAINS/DEFINES/CALLS/IMPLEMENTS/EXTENDS 1:1，CFG 需拆 NEXT/TRUE/FALSE）

**Step 3 具体改动**：

1. 把 `SootUpPocCli.java` 升级成 `JavaWorkerMain.java`：
   - 接 PG queue（用 JDBC dequeue，或 codex 推荐用 Go shim subprocess —— 见下）
   - 接 S3 下载 source.zip（MinIO Java SDK）
   - 用 proto/ir/v1/analysis.proto 生成 Java stub（protoc-gen-java）
   - emit IR proto bytes 而非 JSON
   - 写 Neo4j（用现有 Go writer，通过子进程或 RPC）

2. **架构决策点**：worker 完全是 Java 进程，还是 Go shim + Java JNI/subprocess？
   - 推荐：**Go shim 模式**——主 Go worker 沿用，发现 language=java 时 fork Java subprocess（fat jar），喂 source 路径，读 stdout 的 proto bytes
   - 理由：减少 Java 端 PG queue / S3 / Neo4j client 工作量；复用 Go 生态客户端
   - Java 子进程只做："读 source 路径 → SootUp 分析 → 写 IR proto 到 stdout"

3. 新 image `code-scalpel-worker-java-soot:latest`（基于 eclipse-temurin:21-jre + SootUp fat jar）

4. docker-compose worker-java-runtime：
   - 切换 image 到新 SootUp worker image
   - 关 `CS_JAVA_ENGINE=false`（不再走 v1.2.1 LSP 路线）
   - 加 env `CS_JAVA_ENGINE_SOOT=true` 让 Go shim 选 SootUp 子进程路径

5. spring-core fixture 端到端验证：
   - 终态 success
   - Neo4j 边类型数 ≥ 5（CONTAINS/DEFINES/CALLS/IMPLEMENTS/EXTENDS 必须全有）
   - 节点数 > 100K（vs LSP 路线 19K）

### Step 4: Joern Scala 转换器（CPG → IR proto，~2-3h）

**目标**：写 Joern 内 Scala 脚本，导入 CPG，emit ADR-0004 IR proto，绕开 joern-export 的 dataflow bug。

**起点资料**：
- `agentic/tasks/202605270615-w1-joern-benchmark/stats/`：3 fixture 实测 CPG NodeType/EdgeType 分布
- `02-cpg-to-adr-mapping.md`：CPG → ADR 详细映射表
- Joern 安装：`agentic/tasks/202605270615-w1-joern-benchmark/joern-install/`（被 .gitignore，需 install.sh 重建）

**Step 4 改动**：

1. 写 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`：
   - `@main def main(cpgPath: String, outPath: String)`
   - 用 Joern shell API 遍历 CPG 节点和边
   - 按 02-cpg-to-adr-mapping.md 转换：
     - `AST` → CONTAINS（按 NodeKind 判断）
     - `CONTAINS` → CONTAINS（直通）
     - `CFG` → CFG_NEXT（rust2cpg 的 CONDITION/TRUE_BODY/FALSE_BODY → CFG_TRUE/FALSE_BRANCH）
     - `CALL` → CALLS
     - `BINDS` → DEFINES
     - `REF` → REFERENCES
     - `REACHING_DEF` → READS/WRITES（根据 def/use 判断方向）
     - `EVAL_TYPE` → FIELD_OF_TYPE / ACCEPTS / RETURNS（根据 source 节点角色）
     - 过滤 DOMINATE/POST_DOMINATE/PARAMETER_LINK（程序分析中间态，不暴露）
   - 输出 IR proto bytes
2. 测：用 tokio.bin.zip 跑出 IR proto，反序列化验证

### Step 5: worker-joern 容器（Rust/C/C++/Python 一锅端，~3h）

**目标**：构建 production worker-joern image，支持多语言；通过 Go shim dispatch。

**Step 5 改动**：

1. 新 image `code-scalpel-worker-joern:latest`：
   - 基于 eclipse-temurin:21-jre
   - 装 Joern v4.0.x release（`joern-cli.zip`，~500MB）
   - 拷贝 Step 4 的 `cpg-to-ir.sc` 进 image
   - entrypoint：读 STDIN 拿到 (language, source_path)，跑 `joern --script cpg-to-ir.sc --param ...`，输出 proto 到 stdout
2. docker-compose 新加 service `worker-joern-runtime`（替代当前 worker-rust-runtime）
3. Go worker shim 改：
   - language=rust → fork worker-joern subprocess（rust2cpg）
   - language=c / cpp → fork worker-joern（c2cpg）
   - language=python → fork worker-joern（pysrc2cpg）
4. 端到端：tokio / opencv-mini / requests-mini fixture 跑通

### Step 6: TS Compiler API worker（~2h）

**目标**：Node.js worker，用 typescript npm package 做 TS/JS 分析。

**Step 6 改动**：

1. 新 image `code-scalpel-worker-ts:latest`（node:22-alpine + typescript）
2. 写 `worker-ts/index.ts`：
   - 用 `ts.createProgram()` + `ts.TypeChecker` 拿到完整 AST + types
   - 遍历 AST，emit ADR-0004 边类型（自建 callgraph：扫每个 CallExpression 用 checker.getResolvedSignature() 解析 callee）
   - 输出 IR proto JSON 到 stdout
3. docker-compose 加 service `worker-ts-runtime`
4. Go worker shim：language=typescript/javascript → fork worker-ts subprocess
5. 端到端：vscode-mini fixture

## 关键约束（不能忘）

- **所有 worker emit 必须符合 ADR-0004 词表**（33 类边，含 v1.1.3 新增 OVERRIDES）
- **每 worker 落地立即接 contract fixture**（不要等 Step 6 才统一测）
- **CodeQL 不能用**（私有代码需 GHAS）
- **Stack Graphs 不能用**（GitHub 2025-09-09 archived）
- **Joern joern-export 在 Java lambda/method ref NPE**（必须用 Scala script 绕开）
- **proto 改动用 protoc 重生成时**：用 `--go_out=/tmp/...` + `--go_opt=paths=source_relative`，然后 `cp /tmp/.../ir/v1/analysis.pb.go proto/ir/v1/` —— 直接 `--go_out=.` 会写错位置

## 已 land 的相关 commit（上游基础）

```
9986fad docs(adr,proto): ADR-0004 v1.1.3 — 新增 OVERRIDES
4cff2e4 docs(task): W1 Track C Glean / Kythe schema 调研
216b9db docs(task): W1 Track B Joern multi-lang benchmark + 决策落盘
c3cf28a docs(task): W1 Track A SootUp POC 补录
839b8b9 docs(sootup): 补录 POC 推送记录
cc7459b chore(sootup): 新增 SootUp Java POC（含 Maven 工程）
477a97b docs(task): 静态分析工具调研 v1→v3
d6f7e61 feat(deploy): 集成 jdt.ls + rust-analyzer 到 production worker 镜像
6812169 fix(analyzer): rustanalyzer 识别 impl 块
c4f6d2e fix(neo4j): writer 多层容错
c0e7e88 docs(adr): ADR-0004 v1.1.2 — 扩 IMPORTS/CONTAINS target
```

## 当前部署状态

- Docker stack: postgres / neo4j / minio / redis / server / worker / worker-java-runtime / worker-rust-runtime / generation-worker 全运行中
- 3 个 default sample projects：prometheus (Go, ✅) / spring-core (Java, ⚠️ LSP only 3 类边) / tokio (Rust, ⚠️ LSP only 4 类边)
- v1.2.1 LSP 路线仍 land 作 fallback；Step 3 上线后 spring-core 应该出 6+ 类边

## 关键文件目录速查

```
docs/adr/0004-vocabulary-domain-range.yaml           # ADR-0004 v1.1.3 词表（33 类边）
proto/ir/v1/analysis.proto                           # IR proto（EDGE_TYPE_OVERRIDES = 33）
pkg/graph/neo4j/writer.go                            # writer 多层容错（orphan stub / SHACL drop）
pkg/analyzer/javajdt/                                # v1.2.1 LSP Java analyzer（作 Step 3 fallback）
pkg/analyzer/rustanalyzer/                           # v1.2.1 LSP Rust analyzer（作 Step 5 fallback）
agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/ # Track A POC 基础（Step 3 起点）
agentic/tasks/202605270615-w1-joern-benchmark/       # Track B 数据（Step 4-5 起点）
agentic/tasks/202605270849-static-analyzer-survey/06-research-v3.md  # 调研 canonical
```

## 恢复立刻执行

```
当上下文压缩完成后，按 Step 3 → Step 4 → Step 5 → Step 6 顺序执行：
1. 立刻派 codex 双模型并行 Step 3（spark + gpt-5.5-high）
2. 同时另派 codex 启动 Step 4 (Joern Scala 转换器)
3. Step 3 + Step 4 都完成 + 测试通过后，启动 Step 5
4. Step 5 完成后启动 Step 6
5. 最后端到端用 prometheus + spring-core + tokio 三 fixture 验证全链路
```

## 进度（实时刷新）

Step 3-6 全部 land：

- Step 3 SootUp Java worker ✅ commit `bf77eb8`
- Step 4 cpg-to-ir.sc ✅ commit `9aeacef`
- Step 5 worker-joern 容器 ✅ commit `ae8b77a`
- Step 6 worker-ts ✅ commit `70db3c6`
- Phase B1 cpg-to-ir.sc WRITES 修复 ✅ 同 70db3c6

**Phase 2 进行中**（用户授权全权收口，6 语言对标 Go 17 类边）：

- Phase B2（SootUp 扩边到 ≥12 类）：codex 双跑 `bh54cgf4g` + `bxbrd3rec`
- Phase C1（4 个新语言样例 redis/leveldb/fastapi/prettier）：codex `bfhzn4afj`
- Phase C2 docker 镜像 build + self-test：pending（Joern zip 预下载 `bqdhirj5o`）
- Phase C3 7 语言 fixture e2e：pending
- Phase D 浏览器实测 + tag v1.3.0：pending

详见：
- memory `v1_3_autonomy_directive.md`（用户授权 + 不允许偷工）
- memory `v1_3_quality_baseline.md`（Go 23 类边，跨语言 baseline 17 类）

## 关键参考路径（已 land）

```
pkg/analyzer/javasoot/    # Step 3 Java SootUp Go shim
pkg/analyzer/joern/        # Step 5 Joern Go shim
pkg/analyzer/typescript/   # Step 6 TS Compiler API Go shim
deployments/docker/worker-java-soot/   # Step 3 image
deployments/docker/worker-joern/        # Step 5 image
deployments/docker/worker-ts/            # Step 6 image
agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc  # Step 4 + B1 修复
```

## 用户偏好（不要违反）

- commit message 中文（type(scope) 前缀保英文；技术名词不硬翻译）
- 中文文档（新加坡风格）
- worktree 必须在仓库父目录，禁止仓库内
- 复杂活推荐 codex 双模型并行（spark + gpt-5.5-high）+ Claude 选优
- 三方协作（codex / claude / agy）—— agy 设计顾问角色用 `--sandbox`，不要 `--dangerously-skip-permissions`
