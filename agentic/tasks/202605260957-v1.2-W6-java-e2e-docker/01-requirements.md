# 01-需求分析：v1.2 W6 — Java JDT e2e in docker + 收口 ADR-0003 v0.5.0

> task-id：202605260957-v1.2-W6-java-e2e-docker
> 上游：[W5 Java EdgeType batch 2](../202605260525-v1.2-W5-java-edgetype-batch2/) commit `30340eb`

---

## 1. 背景

W3-W5 已实现 Java JDT analyzer 主线（accumulator：**11 NodeType + 15 EdgeType**）。所有单测使用 mock LSP server (`pkg/analyzer/javajdt/analyzer_test.go` 中的 `mockLspServer`)，没有真跑 Eclipse JDT LS 验证：

- 实际 `documentSymbol` 返回的 detail 字段格式（如 `(T) : T`、`(Logger) throws IOException`、`<T extends Comparable<T>>`）是 W4/W5 设计时根据 LSP 协议推断，未必和 jdt.ls 1.41.0 真实输出 byte-for-byte 一致
- `prepareCallHierarchy` / `outgoingCalls` / `typeHierarchy` 的真实响应未走通
- W3-W5 的 fixture 单测全部 PASS，但不等于 "docker 里 jdt.ls 真跑产出符合预期"

W6 任务有两条主线：

- **A. e2e 通路**：在 worker-java 容器内真跑 jdt.ls + `Sample.java`，捕获真实 IR 产出，对比设计预期，定位 mock 与真实的偏差并修复
- **B. 验收门槛收口**：ADR-0003 v0.4.0 写明 Java acceptance gate 是 **≥12 NodeType + ≥22 EdgeType**；W5 收尾 11 NT + 15 ET，距门槛差 **+1 NT + +7 ET**。W6 必须把这块缺口补齐，避免遗留到 Rust sprint 之后

---

## 2. 目标

### 2.0 v1.2 sprint kickoff §5 Java W6 末验收对照

`agentic/tasks/202605260930-v1.2-engine-swap-kickoff/03-design.md:127-138`：

| kickoff §5 项 | 标准 | W6 本任务承担 | 备注 |
|---|---|---|---|
| NodeType 覆盖 | 12+ / 17 | ✅ 本任务收口 | +1 NT |
| EdgeType 覆盖 | 22+ / 28 | ✅ 本任务收口 | +7 ET |
| spring-boot-demo e2e | CALLS ≥ 100 / IMPLEMENTS ≥ 5 / EXTENDS ≥ 5 | ⚠️ **W6 仅跑 Sample.java + 合成多文件 fixture**；spring-boot-demo 全量推迟到 W15（Worker e2e）| 真 spring-boot 工程文件量大；synthetic fixture 验语义 + W15 上 Worker 跑真项目 |
| SHACL 0 reject | ✅ | ✅ 本任务校验 | ADR-0004 dom/range |
| 性能 中位数 ≤ 50ms / 文件 | ⚠️ 本任务收**冷启 metric**；如 jdt.ls cold start ≥ 5s 则 W14 灰度优化 | jdt.ls 首次 init ~5-30s 是已知特性 |
| tree-sitter fallback | ✅ Java engine 关闭时仍可分析 | ❌ 本任务**不动 Worker / Registry**；W14 接入时一起做 | Registry 改动属于 W14 范围 |

### 2.1 e2e harness（主线 A）

- 在 `deployments/docker/worker-java/Dockerfile` 镜像基础上，提供一个可重复执行的 e2e 入口
- 入口能完整跑通：
  1. 启动 jdt.ls 进程（jdt-language-server-1.41.0）
  2. `Initialize` + `didOpen` `Sample.java`
  3. `documentSymbol` / `prepareCallHierarchy` / `outgoingCalls` / `typeHierarchy/supertypes` 真实请求
  4. 解析为 IR + 写出 JSON snapshot 到磁盘
  5. 校验：节点/边数符合预期、provenance 字段满足分级、每条边 source/target 都能解析回 IR 节点
- e2e 失败必须 exit non-zero（不允许"看起来跑了"但没 assertion）
- e2e 在本机直跑（host go test 或 docker exec）；CI 接入留给后续 sprint

### 2.2 缺口闭合（主线 B）

补 **+1 NodeType + +7 EdgeType** 让 Java JDT 累计到 **≥12 NT + ≥22 ET**，达到 ADR-0003 v0.4.0 验收门槛。

具体补哪些 → 03-design 决定（基于 agy 调研报告：jdt.ls reachable 候选清单）。当前已知候选池：

| 类型 | 候选 | 备注 |
|---|---|---|
| NodeType | `MODULE` | Java 9+ `module-info.java`，需扩 fixture |
| NodeType | 加强 `VARIABLE` / `PARAMETER` 已实现 | 已计入 11 NT，不再算 +1 |
| EdgeType | `OVERRIDES` | `@Override` 注解 + supertype 方法签名匹配 |
| EdgeType | `READS` / `WRITES` | LSP DocumentHighlight 或 textDocument/references |
| EdgeType | `CAPTURES` | Java lambda 闭包（fixture 暂无 lambda，需扩） |
| EdgeType | `THROWS` | 区别于 W5 PANICS_WITH（throw 语句 vs throws 子句）|
| EdgeType | `ANNOTATED_BY` | `@Override` / 自定义注解 |
| EdgeType | `HAS_PARAM` | METHOD → PARAMETER |
| EdgeType | `INSTANTIATES` | `new X()` 实例化 |
| EdgeType | `RESOLVES_TO` | symbol 解析（reference → declaration）|

补的项必须满足：
- jdt.ls 1.41.0 实际可达（不依赖 Java Extension Bundle 等非标插件，除非容器已装）
- ADR-0003 词表中已存在的 EdgeType / NodeType（不新立词表）
- ADR-0004 SHACL domain/range 校验通过

### 2.3 ADR-0003 v0.5.0

W6 实施完成后：

- ADR-0003 Java 列对应单元格升 ✅ / ⚠️（Tier 1 / Tier 2）
- v0.5.0 history 行写入
- v0.4.0 行已含 W5 升级，本次只补 W6 新增

#### 2.3.1 W3/W4 stale 单元格清理

W5 发现 W3/W4 实施完成后并**未**更新 ADR-0003 对应单元格（commit `4dbca8a` / `5ac31a9` 不含 ADR diff）。W6 必须同步修正：

| 类别 | 项 | 当前 ADR 标 | 应改为 | 实施周 |
|---|---|---|---|---|
| NodeType | `PACKAGE` | ❌（treesitter ...）| ✅（JDT documentSymbol 推导 package 节点）| W3 |
| NodeType | `FILE` | ❌ | ✅ | W3 |
| NodeType | `VARIABLE` | ❌ | ✅（JDT kind=13）| W3 |
| NodeType | `CONSTANT` | ❌ | ✅（JDT kind=14）| W3 |
| NodeType | `FIELD` | ❌ | ✅（JDT kind=8）| W3 |
| NodeType | `PARAMETER` | ❌ | ✅（JDT kind=8 inside Method）| W3 |
| EdgeType | `DEFINES` | ❌ | ✅（W4 walkSymbols 推导）| W4 |
| EdgeType | `DECLARES` | ❌ | ✅（file → top-level type）| W4 |
| EdgeType | `IMPORTS` | ❌ | ✅（regex import 解析）| W4 |
| EdgeType | `IMPLEMENTS` | ❌ | ✅（typeHierarchy interface supertypes）| W4 |
| EdgeType | `EXTENDS` | ❌ | ✅（typeHierarchy class supertypes）| W4 |

修正后这些不算 "W6 新增"，本质是审计 ADR 与代码一致。

> ⚠️ 注：每个单元格的应标 ✅ / ⚠️ 必须**先由 e2e 真跑实测确认**才能改 ADR；如真跑产 0 条则代码侧有 bug，必须修代码而非维持 ❌ 标。

### 2.4 fixture 升级

`example/testdata/java-spike/Sample.java` 按 03-design 选定的候选扩展：
- 若选 MODULE → 加 `module-info.java`
- 若选 OVERRIDES → 让 `UserService` 真正 override `Repository.save`（已 implements 但 W5 没在 Java 层真显式 override，需 `@Override` 注解）
- 若选 CAPTURES → 加 lambda（如 `Function<String, String> upper = s -> s.toUpperCase();`）
- 若选 INSTANTIATES → 加 `new XXX()`

### 2.5 e2e 抓出的产出基线

跑完真实 jdt.ls 后，把抓到的 IR JSON 落到 `agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json`，作为后续回归参考。

---

## 3. 非目标

- 不接 Worker.executeJob（W14）
- 不动 Rust 引擎（W7-W12）
- 不优化 jdt.ls 性能 / 启动时间（W14 灰度时再调）
- 不引入 Java Extension Bundle（如 Maven / Gradle 项目支持）—— 保持 spike PoC 简洁
- 不 CI 集成（CI 接入 → 后续 sprint）
- 不动 graph_write / Neo4j / MinIO 端到端（W14-W15）

---

## 4. 输入

| 输入 |
|---|
| W5 `pkg/analyzer/javajdt/{analyzer,symbols,signatures,callhierarchy,heuristics,typehierarchy,imports,jdt_process,files}.go` |
| `deployments/docker/worker-java/Dockerfile`（jdt-language-server-1.41.0-202502261506 已锁定）|
| `example/testdata/java-spike/Sample.java`（W5 已扩展 generics / throws / cast / 跨方法调用）|
| ADR-0001 词表（NodeType / EdgeType / provenance 取值）|
| ADR-0003 v0.4.0 Java 列状态 + acceptance gate |
| ADR-0004 SHACL domain/range |
| ADR-0006/0007 Java/Rust analyzer 总体设计 |
| LSP 3.17 spec：documentSymbol / callHierarchy / typeHierarchy / declaration / references / documentHighlight |
| agy 调研报告（W6 task dir 内）→ +1 NT + +7 ET 候选清单 |

---

## 5. 输出

| 文件 | 用途 |
|---|---|
| `cmd/spike-jdt/main.go` 或 `pkg/analyzer/javajdt/e2e_test.go`（//go:build e2e）| e2e harness 入口 |
| `scripts/spike-java-e2e.sh`（可选）| docker 包装脚本 |
| `pkg/analyzer/javajdt/<new files>.go` | 补 +1 NT + +7 ET 产出代码 |
| `pkg/analyzer/javajdt/*_test.go` | 新增项单测 |
| `example/testdata/java-spike/Sample.java` 或 `Sample2.java` / `module-info.java` | fixture 扩展 |
| `agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json` | e2e 真跑产出 snapshot |
| `docs/adr/0003-vocabulary-coverage-matrix.md` | Java 列升级 + v0.5.0 history 行 |
| `docs/adr/0006-java-jdt-engine.md` 或 0007 | 同步 W6 实施事实（若需要）|

---

## 6. 约束

- e2e harness 必须能在没有 jdt.ls 环境的 host 上 skip（不强制 host 装 jdt.ls）；docker 内必跑
- 真跑 IR 产出与 W5 mock 单测产出**应该一致**；若不一致，必须修代码而非"调测试"
- 新增 +1 NT + +7 ET 全部走 [[ADR-0001]] 词表，不立新词
- 新边 properties 必填：Tier 1 → `provenance=static`，Tier 2 → `provenance=heuristic_java_*`
- 新节点 id 命名沿用 ADR-0001 §2.3：`module:<name>` / 等
- LSP request 单次 30s timeout（W5 已锁）
- 不破坏 W5 现有单测（11 NT + 15 ET baseline 保持）

---

## 7. 风险

| 风险 | 缓解 |
|---|---|
| jdt.ls 真实 detail 与 W5 设计偏差（如 throws 在 detail 中位置 / 泛型展开格式）| e2e 跑出来与预期不同时，**优先调代码 parse 逻辑**而非调测试期望 |
| jdt.ls 启动慢（cold start 10-30s）→ e2e 超时 | 单独配 jdt.ls 启动 60s timeout |
| 候选 +7 ET 中 READS/WRITES 需要 DocumentHighlight + scope；如果 jdt.ls 1.41.0 单文件 documentHighlight 不返回完整结果，需降级到 references | agy 调研报告确认 reachability 后再定 |
| `module-info.java` jdt.ls 单文件分析支持有限（需要 module path）| 若 MODULE 失败，候选切到 INSTANTIATES（`new X()` regex / LSP hover）|
| docker e2e 在本机磁盘紧张时无法跑（参考 CLAUDE.md Docker 资源约束）| 跑前 `docker system df` 检查；用现有 `code-scalpel-worker:latest` 镜像避免重 build |
| 双 codex 实施分歧 | gpt55h 倾向（W5 经验）；spark 用于 e2e shell harness 等 mechanical 部分 |

---

## 8. 验收

- ✅ `go build ./...`
- ✅ `go test ./pkg/analyzer/javajdt/... -v -count=1`（W5 baseline + W6 新增单测全 PASS）
- ✅ `go vet ./pkg/analyzer/javajdt/...`
- ✅ e2e harness 在 docker 内真跑 jdt.ls + Sample.java 成功 → IR JSON snapshot 落盘
- ✅ snapshot 含 **≥12 NodeType + ≥22 EdgeType**（不含 UNSPECIFIED）
- ✅ snapshot 与 mock 单测产出在 NT/ET kind 维度一致
- ✅ ADR-0003 Java 列 +1 NT + +7 ET 单元格升级标记
- ✅ ADR-0003 v0.5.0 history 行写入
- ✅ Tier 1 边 `provenance=static`；Tier 2 边 `provenance=heuristic_java_*`
- ✅ SHACL 兼容（ADR-0004 dom/range 不违规）

---

## 9. 与上游/下游的关系

- **上游**：W5（commit `30340eb`）确立 11 NT + 15 ET baseline + mock 单测
- **下游**：W7 启动 Rust 引擎（rust-analyzer LSP），W6 的 e2e harness 设计应能为 W7-W12 复用（同构）
- **闭环**：W6 完成后 Java JDT 主线视为 "engine-ready"，剩余 W14 Worker 接入 + W15 e2e + W16 demo & tag
