# Step 4: Joern Scala 转换器（CPG → ADR-0004 IR proto）

> 写一个 Joern Scala 脚本 `cpg-to-ir.sc`，读 Joern CPG，emit 符合 ADR-0004 词表的 IR proto bytes。
> 绕开 joern-export 在 Java lambda/method ref 触发 DdgGenerator NPE 的已知 bug。
> 实施 agent 必读这份 brief + HANDOFF.md + 02-cpg-to-adr-mapping.md，再动手。

---

## 0. Why

v1.3 Step 5 worker-joern 容器需要把 Joern v4 产出的 CPG 转成 Code Scalpel 标准 IR proto（ADR-0004 33 类边）。
原本设想用 `joern-export --repr cpg --format protobuf`，但 Joern v4 的 joern-export 必跑 dataflow pass，遇 Java lambda / Rust method ref 触发 `NoSuchElementException: next on empty iterator`（DdgGenerator NPE），spring-core 直接挂。

绕开方案：写一个 Joern 内的 Scala 脚本，直接遍历 CPG 节点 + 边，emit proto bytes 到 stdout / 文件。完全跳过 joern-export 的 dataflow 流程。

---

## 1. 输入输出（强契约）

### 输入

CLI 形式：

```
joern --script cpg-to-ir.sc --param cpgPath=<cpg.bin path> --param outPath=<output proto file path> --param language=<go|java|rust|c|cpp|python|typescript>
```

- `cpgPath`：Joern produce 的 `.bin` 二进制 CPG 文件（由 javasrc2cpg / rust2cpg / c2cpg / pysrc2cpg 等 frontend 产出）
- `outPath`：输出 proto bytes 二进制文件路径
- `language`：当前 CPG 来源语言（用于 mapping 决策，比如 rust2cpg 有 CONDITION/TRUE_BODY/FALSE_BODY 子边类型）

### 输出

`outPath` 写一个 `irv1.AnalysisResult` proto 序列化的二进制文件。

字段填充：
- `project_id` = 从 CPG metadata 读 `MetaData.root` 或留空让 Go 端补
- `language` = CLI 入参 language
- `analyzer_version` = "joern-v4-cpg-to-ir-v0.1"（写死，未来 bump）
- `analyzed_at` = 现在
- `nodes` / `edges` = CPG 转换结果
- `metrics` = 节点/边统计

---

## 2. CPG → ADR-0004 mapping（按 02-cpg-to-adr-mapping.md）

### 1:1 直接对应

| Joern EdgeKind | ADR-0004 EdgeType |
|---|---|
| `CONTAINS` | EDGE_TYPE_CONTAINS |
| `CALL` | EDGE_TYPE_CALLS |
| `IMPORTS` | EDGE_TYPE_IMPORTS |
| `CFG` | EDGE_TYPE_CFG_NEXT |
| `BINDS` | EDGE_TYPE_DEFINES（过滤 method→MEMBER 子集，保留 TYPE_DECL→METHOD） |

### 需要 schema 转换

| Joern EdgeKind | ADR-0004 处置 | 转换策略 |
|---|---|---|
| `AST` | EDGE_TYPE_CONTAINS / EDGE_TYPE_DECLARES | 按父子节点类型判断（TYPE_DECL→METHOD = CONTAINS；FILE→TYPE_DECL = DECLARES） |
| `REACHING_DEF` | EDGE_TYPE_READS / EDGE_TYPE_WRITES | 看 source 节点的 def/use 角色 |
| `EVAL_TYPE` | EDGE_TYPE_FIELD_OF_TYPE / EDGE_TYPE_ACCEPTS / EDGE_TYPE_RETURNS | 按 source 节点类型分流（MEMBER→FIELD_OF_TYPE / METHOD_PARAMETER_IN→ACCEPTS / METHOD_RETURN→RETURNS） |
| `REF` | EDGE_TYPE_REFERENCES | 通用引用 |
| `RECEIVER` / `ARGUMENT` | **不发独立边**，可合并进 CALLS edge.properties.receiver_id / argument_id | callsite 关系，不是图谱直接关心的语义 |

### 必须过滤掉（不发）

- `DOMINATE` / `POST_DOMINATE`（程序分析中间产物）
- `PARAMETER_LINK`（CPG 内部 in→out 链接，非语义）
- `CDG`（控制依赖图，ADR 不暴露）

### rust2cpg 特殊处理

rust2cpg 把条件分支信息编码进 CFG 子类型（CONDITION / TRUE_BODY / FALSE_BODY），需要拆成：
- CONDITION → EDGE_TYPE_CFG_NEXT
- TRUE_BODY → EDGE_TYPE_CFG_TRUE_BRANCH
- FALSE_BODY → EDGE_TYPE_CFG_FALSE_BRANCH

### IMPLEMENTS / EXTENDS（Joern 不直出，需推导）

从 TYPE_DECL 节点的 `inheritsFromTypeFullName` 列表推导：
- 第一个继承指 EXTENDS（如果是 class）；后续指 IMPLEMENTS
- 或全部为 IMPLEMENTS（如果当前 TYPE_DECL 自己也是 interface 且 frontend 是 Java）

---

## 3. CPG Node → IR Node mapping

| Joern NodeKind | ADR-0004 NodeType |
|---|---|
| TYPE_DECL（kind=class/interface/struct/trait） | NODE_TYPE_CLASS / NODE_TYPE_INTERFACE / NODE_TYPE_STRUCT |
| METHOD | NODE_TYPE_METHOD（属于 type）或 NODE_TYPE_FUNCTION（顶层） |
| MEMBER | NODE_TYPE_FIELD |
| METHOD_PARAMETER_IN | NODE_TYPE_PARAMETER |
| METHOD_RETURN | NODE_TYPE_RESULT |
| LOCAL | （内部，不暴露）|
| BLOCK | NODE_TYPE_BASIC_BLOCK（可选）|
| FILE | NODE_TYPE_FILE |
| NAMESPACE / NAMESPACE_BLOCK | NODE_TYPE_PACKAGE |

---

## 4. 落地文件

### 新增

1. `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`
   - Scala 脚本，`@main def main(cpgPath: String, outPath: String, language: String): Unit`
   - 用 Joern shell API：`importCpg(cpgPath)` 后用 `cpg.all` / `cpg.method.*` 遍历
   - Output 写 proto bytes 到 outPath

2. `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir-test.sh`
   - 测试脚本：对 tokio fixture（已在 fixtures/）跑 rust2cpg → cpg-to-ir.sc → 验证 outPath proto 解析
   - 用 `protoc --decode` 或 Go 程序反序列化验证

3. `agentic/tasks/202605271112-v1.3-step4-joern/04-verification.md` + `05-delivery.md` + `commands.md`

### 不修改

- 不动 Go 代码（Step 5 才接 worker-joern）
- 不动 proto/ir/v1/analysis.proto（v1.1.3 词表足够）
- 不动 ADR-0004 yaml

---

## 5. 验证标准（必跑）

1. **脚本能跑**：tokio fixture 跑通无 NPE
   ```
   cd agentic/tasks/202605270615-w1-joern-benchmark/
   ./install.sh  # 重建 joern-install/（若不存在）
   ./joern-install/joern-cli/joern --script cpg-to-ir.sc \
       --param cpgPath=$PWD/work/tokio/cpg.bin \
       --param outPath=/tmp/tokio-ir.bin \
       --param language=rust
   ```
2. **输出能解析**：用 protoc 或 Go 反序列化验证：
   ```
   protoc --decode=codescalpel.ir.v1.AnalysisResult proto/ir/v1/analysis.proto < /tmp/tokio-ir.bin | head -50
   ```
   或写个 5 行 Go 程序 `proto.Unmarshal(...)` 看 metrics
3. **边类型分布合理**：
   - tokio：≥ 5 类 ADR 边（CONTAINS / DEFINES / CALLS / CFG_NEXT / READS or WRITES）
   - 节点数 > 30K（vs 实测 CPG 100K 全节点；mapping 后保留部分）
   - 边数 > 50K（vs 实测 CPG 280K 全边；过滤 DOMINATE/POST_DOMINATE 后保留大头）
4. **无空 type / 异常字段**：spot-check 5 个 node + 5 个 edge type 字段非 UNSPECIFIED

---

## 6. 关键约束（不能违反）

- **必须用 Joern 内置的 Scala API**（`io.shiftleft.codepropertygraph.generated.*` + `io.shiftleft.semanticcpg.language.*`）—— 不要用外部 Scala 编译，直接走 joern shell
- **不能依赖 joern-export**（已知 Java lambda NPE）
- **proto bytes 直接写 outPath**：用 `io.shiftleft.proto.cpg.Cpg` 之类 cpg 内置 protobuf 库（有），或者用 google protobuf-java 的 Scala 包装
- **强边自环 / 重复 to-one 必须 drop**：ADR-0004 v1.1.x writer 拒收；emit 阶段过滤
- **CFG self-loop 例外**：CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH 自环要保留（loop back-edges 合法）
- **文档新加坡中文**

---

## 7. 参考资料

| 资料 | 路径 |
|---|---|
| HANDOFF | `agentic/tasks/202605270615-v1.3-polyglot-workers/HANDOFF.md` |
| ADR | `docs/adr/0004-vocabulary-domain-range.yaml` |
| Proto | `proto/ir/v1/analysis.proto` |
| CPG→ADR mapping | `agentic/tasks/202605270615-w1-joern-benchmark/02-cpg-to-adr-mapping.md` |
| Joern install | `agentic/tasks/202605270615-w1-joern-benchmark/install.sh`（重建 joern-install/） |
| Fixtures | `agentic/tasks/202605270615-w1-joern-benchmark/fixtures/` 由 bench.sh 准备 |
| Stats | `agentic/tasks/202605270615-w1-joern-benchmark/stats/` 三 fixture CPG NodeType/EdgeType 分布 |

---

## 8. 实施完成后

1. 在 `agentic/tasks/202605271112-v1.3-step4-joern/` 写 04 + 05 + commands.md
2. **不要自己 commit**（codex sandbox 写不进 .git/worktrees lock）—— Claude 端拿到改动后统一 commit
