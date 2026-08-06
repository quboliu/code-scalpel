# Phase B2: SootUp Java POC 扩边到 ≥12 类（Production 化）

> 当前 `JavaWorkerMain.java` emit 6 类边（CONTAINS / DEFINES / CALLS / IMPLEMENTS / EXTENDS / CFG 折叠）。
> 跨语言 baseline 17 类，必须扩到 ≥ 12 类，对标 Go pkg/analyzer/golang 的水平。

---

## 0. Why

用户 directive：6 语言图谱质量必须对标 Go 水平（Go 实测 23 类边，去掉 6 类 Go 专属 = 17 类跨语言 baseline）。
当前 SootUp POC 只产 6 类，差 6+ 类。

实施 agent 必读这份 brief + 02-mapping-to-adr.md + 现 JavaWorkerMain.java，再动手。

---

## 1. 目标产出（从 6 类 → ≥ 12 类）

### 必加（按优先级）

1. **ACCEPTS** —— `Parameter → ParamType`：用 SootUp `SootMethod.getParameterTypes()` 拿；按 brief.md §1 架构 emit per-parameter 节点 + 边
2. **RETURNS** —— `Method → ReturnType`：用 SootUp `SootMethod.getReturnType()`
3. **FIELD_OF_TYPE** —— `Field → FieldType`：用 SootUp `SootField.getType()`
4. **OVERRIDES** —— `Method → ParentMethod`（v1.1.3 新加）：
   - 算法：对每个 SootMethod m，遍历其声明类的所有 supertype（包含 interfaces），查找同 name + 同 subSignature 的方法
   - SootUp API：`SootClass.getSuperClass()` / `SootClass.getInterfaces()` / `view.getClass(...)`
5. **READS / WRITES** —— `Method → Field/Local`：遍历 Jimple body
   - JFieldRef / JStaticFieldRef in use site → READS
   - JFieldRef / JStaticFieldRef in def site → WRITES
   - Jimple `AbstractDefinitionStmt.getLeftOp()` = def, getRightOp() use chain
6. **CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH** —— 当前 POC 折叠所有 successor 为 CFG。
   要按 ADR-0004 canonical 拆：
   - `JIfStmt`：true branch → CFG_TRUE_BRANCH，fall-through → CFG_FALSE_BRANCH
   - `JSwitchStmt`：每个 case branch → CFG_TRUE_BRANCH（带 case_value property）；default fall-through → CFG_FALSE_BRANCH
   - 普通 sequence → CFG_NEXT

### 加分（如果还有余力）

7. **INSTANTIATES** —— `Method → Class`：遍历 `JNewExpr` / `JStaticInvokeExpr` 的 `<init>` invocation
8. **TYPE_ASSERTS** —— `Method → TargetType`：遍历 `JCastExpr`
9. **CAPTURES** —— Java lambda 已 lowering 到 synthetic method；启发式：对 `invokedynamic` LambdaMetafactory bootstrap，从 BSM args 拿被 capture 的字段/局部
10. **IMPORTS** —— Java import 在 bytecode 不可恢复，**不要产**（02-mapping-to-adr.md 已明确）
11. **DECLARES** —— 需要 source jar 才有完整 source path，**优先级低**

---

## 2. ADR-0004 词表约束（不能违反）

- ADR yaml 路径：`docs/adr/0004-vocabulary-domain-range.yaml`
- 33 类边 / 18 类节点
- **必须看 domain / range 约束**——比如：
  - ACCEPTS：src=PARAMETER, dst=类型节点（CLASS/INTERFACE/STRUCT/ENUM/NAMED_TYPE/TYPE_ALIAS/TYPE_PARAM）
  - RETURNS：src=RESULT/METHOD/FUNCTION，dst=类型节点
  - FIELD_OF_TYPE：src=FIELD，dst=类型节点
  - OVERRIDES：src=METHOD, dst=METHOD（v1.1.3）
  - READS：src=METHOD/FUNCTION/BASIC_BLOCK，dst=VARIABLE/CONSTANT/FIELD
  - WRITES：src=METHOD/FUNCTION/BASIC_BLOCK，dst=VARIABLE/FIELD
- **OUT_DEGREE_STRICT_ONE**：ACCEPTS / FIELD_OF_TYPE / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH 等
  - 同 source 同 edge type 多 target → emit dedup keep-first
- **strong-edge self-loop drop**：IMPLEMENTS / EXTENDS / DEFINES / DECLARES / FIELD_OF_TYPE 等不允许自环

writer 端有兜底（pkg/graph/neo4j/writer.go SHACL drop），但 emit 阶段 best-effort 过滤。

---

## 3. 落地文件清单

### 修改

1. `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java`
   - 扩 emit 逻辑，加 6+ 类边
   - 拆 CFG → CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH
   - 新 Type 节点：从 ParameterType / ReturnType / FieldType 推断（如果类型在 view 内有定义则用其 SootClass node id；否则建 NODE_TYPE_NAMED_TYPE 节点）
   - 算法可拆成多个 visitor 类（清晰起见）
2. POC 工程的 pom.xml 不需要改（依赖已够）

### 新增

3. `agentic/tasks/202605271242-v1.3-phaseb2-soot-extend/01-requirements.md` ~ 05-delivery.md + commands.md

### 不动

- `pkg/analyzer/javasoot/`（Go shim 不动；只换 Java fat jar 内 emit 逻辑）
- ADR-0004 yaml（v1.1.3 词表已足够）
- proto/ir/v1/analysis.proto（33 类边已足够）

---

## 4. 验证标准（必跑）

1. **mvn package 通过**：`mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package`
2. **fat jar self-test**：
   ```
   java -jar agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/target/sootup-worker.jar \
        --source /tmp/spring-core-extracted/ --emit proto > /tmp/spring-soot.bin
   ```
   预期：bin 文件 > 1MB
3. **proto decode**：用 protoc 或 Go 程序 `proto.Unmarshal` 解析 + 拉 edge_types_by_type 计数
   - **要求 edge_type count ≥ 12 类**
   - 必须包含：CONTAINS / DEFINES / CALLS / IMPLEMENTS / EXTENDS / ACCEPTS / RETURNS / FIELD_OF_TYPE / OVERRIDES / READS / WRITES / CFG_NEXT
   - 节点数 ≥ POC 基线 241K（不能 regress）
   - 边数 ≥ POC 基线 241K
4. **Go shim 集成测**：`go test -tags integration ./pkg/analyzer/javasoot/...`
5. **ADR domain/range 不违反**：用 pkg/graph/neo4j 的 ValidateEdgeWithEndpoints 检查（可写一段 Go 程序读 proto 跑 validation）

---

## 5. 关键约束（不能违反）

- **SootUp v2.0.0 是稳定基线**：不要升级版本
- **不动 cpg-to-ir.sc**（那是 Step 4 的产物，给 Joern 路线用）
- **不动 ADR yaml / proto**（v1.1.3 已稳）
- **commit message 中文**（type(scope) 前缀保英文；技术名词不硬翻译）
- **文档新加坡中文**
- **OUT_DEGREE_STRICT_ONE emit 时 dedup keep-first**
- **strong-edge self-loop 必须 drop**（writer 兜底不要靠）
- **不要 git commit**（Claude 端 cp 落 main）

---

## 6. 参考资料

| 资料 | 路径 |
|---|---|
| HANDOFF | `agentic/tasks/202605270615-v1.3-polyglot-workers/HANDOFF.md` |
| 当前 JavaWorkerMain | `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` |
| ADR mapping | `agentic/tasks/202605270615-w1-sootup-poc/02-mapping-to-adr.md` |
| ADR yaml | `docs/adr/0004-vocabulary-domain-range.yaml` |
| Proto | `proto/ir/v1/analysis.proto` |
| Go baseline 对照 | `pkg/analyzer/golang/`（看怎么处理 ACCEPTS/RETURNS/READS/WRITES 等） |
| SootUp v2 doc | https://soot-oss.github.io/SootUp/v2_0_0/ |

---

## 7. 实施完成后

1. 写 01-05 + commands.md 到 `agentic/tasks/202605271242-v1.3-phaseb2-soot-extend/`
2. **不要 git commit** —— Claude 端统一 cp 落 main + commit
3. codex-output.log 不要管
