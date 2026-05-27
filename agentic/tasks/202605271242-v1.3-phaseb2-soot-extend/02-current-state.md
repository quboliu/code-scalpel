# 02 现状分析

## 文档信息

- Task ID: 202605271242-v1.3-phaseb2-soot-extend
- 需求标题: Phase B2 扩展 SootUp Java POC emit 边覆盖
- 日期: 2026-05-27
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口：`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java`
- 构建：`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml`
- Proto：POC 工程内生成的 `codescalpel.ir.v1.Analysis`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `JavaWorkerMain.java` | SootUp POC 主入口和 IR emit | 是 |
| `pom.xml` | SootUp v2.0.0、protobuf、shade jar 配置 | 否 |
| `docs/adr/0004-vocabulary-domain-range.yaml` | domain / range 和 cardinality 真理源 | 否 |
| `pkg/analyzer/golang/` | Go baseline 参考 | 否 |
| `pkg/analyzer/javasoot/` | Java worker Go shim | 否 |

## 2. 当前数据流 / 调用链

```text
java -jar sootup-worker.jar --source <path> --emit proto
  -> CliOptions.parse
  -> GraphEmitter.analyze
  -> JavaView(inputLocation).getClasses
  -> emitClass / emitMethod
  -> EmitResult.toProto
```

## 3. 当前实现机制

- `emitClass` 已产出 package / class / field / method 节点，以及 `CONTAINS`、`DEFINES`、`IMPLEMENTS`、`EXTENDS`。
- `emitMethod` 读取 body 后，为每条 Jimple stmt 建 `BASIC_BLOCK` 近似节点，并产出 method `CONTAINS` stmt。
- 调用边通过 invokable stmt 的 `InvokeExpr.getMethodSignature()` 产出 `CALLS`。
- 当前工作树里的 `JavaWorkerMain.java` 已经部分包含 `ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`、基于 `@Override` 注解的 `OVERRIDES`，以及 `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH` 初步拆分。

## 4. 已知问题

- `READS` / `WRITES` 尚未实现，无法达到硬目标 12 类边。
- `OVERRIDES` 当前只在存在 `@Override` 注解时检查直接父类 / 接口，会漏掉无注解 override、祖先类方法和接口父接口方法。
- `JSwitchStmt` 目前仍统一按 `CFG_NEXT` emit，未按 brief 要求把 case branch 标成 `CFG_TRUE_BRANCH`、default / fall-through 标成 `CFG_FALSE_BRANCH`。
- `provenance` 当前多处使用 `sootup`，与 ADR 全局约束示例的 `static` 不一致；应统一为更 canonical 的 `static`，并用额外属性表达 analyzer。
- 局部变量节点目前未建；若要 READS / WRITES 到 local，需要按 ADR target type 建 `VARIABLE` 节点。

## 5. 上下游影响

- 上游依赖是 SootUp v2.0.0 bytecode frontend 提供的 class、field、method、body 和 Jimple stmt API。
- 下游消费的是 POC proto / JSON 输出；新增边和变量节点只增加信息，不改变 CLI 参数或 proto schema。
- writer 端仍有 SHACL drop 兜底，但本任务应在 emit 阶段尽量减少非法边。

## 6. 现状结论

当前实现不满足 Phase B2 硬目标。设计重点是补齐 Jimple use-def 的 `READS` / `WRITES`，把 `OVERRIDES` 改成完整超类型遍历，修正 CFG branch 分类，并统一 emit 端合规保护。
