# SootUp 输出到 ADR-0004 词表的 mapping 草案

## 1:1 对应

| SootUp/POC 原料 | ADR-0004 EdgeType | 说明 |
| --- | --- | --- |
| package -> class | `CONTAINS` | JAR bytecode 没有源文件层级时，可先用 package 作为 class 容器。 |
| method -> statement node | `CONTAINS` | POC 以 statement node 近似 `BASIC_BLOCK`；后续 worker 应改为真实 basic block。 |
| class/interface/enum -> method/field | `DEFINES` | 直接对应 Java type member ownership。 |
| class -> interface | `IMPLEMENTS` | Java 显式 implements。 |
| class -> superclass | `EXTENDS` | Java class 单继承。 |
| interface -> interface | `EXTENDS` | Java interface extends。 |
| method -> invoked method | `CALLS` | 从 Jimple `InvokeExpr` 直接取得 `MethodSignature`。 |

## 需要转换

| SootUp/POC 原料 | 目标 ADR 表达 | 转换策略 |
| --- | --- | --- |
| POC `CFG` | `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH` | 当前 POC 折叠所有 successor。正式 worker 需要识别 `JIfStmt`、`JSwitchStmt`、fallthrough 和 exceptional edge，拆成 canonical CFG_*。 |
| statement node | `BASIC_BLOCK` | POC 为快速验证用 statement 级节点。正式 worker 应按 SootUp `BasicBlock` 聚合后再 emit。 |
| bytecode package | `MODULE` / `PACKAGE` / `FILE` / `DECLARES` | JAR 没有完整源文件路径。若要满足 file-level 词表，需要结合 source jar、SourceFile attribute 或构建系统 metadata。 |
| `sootup.dummy.InvokeDynamic` | `CALLS` 或 worker 内部 lowering | Lambda、record bootstrap 会出现 dummy invoke target。正式 worker 应保留为 CALLS 证据，或转换成 lambda synthetic method / generated record method 的更稳定目标。 |
| method signature parameter / return types | `ACCEPTS` / `RETURNS` | SootUp signature 可取参数与返回类型，但本 POC 未 emit。正式 worker 可 1 次遍历 method signature 转换。 |
| field signature type | `FIELD_OF_TYPE` | SootUp field signature 可取 field type，但本 POC 未 emit。正式 worker 可直接转换。 |
| body field refs / locals uses-defs | `READS` / `WRITES` | SootUp statement exposes field refs、defs、uses；需另写表达式 visitor，不能只看 invoke。 |
| Java casts | `TYPE_ASSERTS` / `CONVERTS_TO` | SootUp Jimple 可观察 cast 表达式；需按 Java cast 语义决定映射，当前 POC 未验证。 |
| generic signature metadata | `TYPE_PARAM_OF` / `CONSTRAINS` | Bytecode Signature attribute 可能提供足够信息，但本 POC 未验证 SootUp v2.0.0 暴露深度。 |
| record | `CLASS` + properties | ADR-0004 无 RECORD node type，建议 Java record 先映射为 `CLASS`，用 properties 标记 `java_kind=record`。 |
| sealed permits | 新属性或新边待 ADR 决策 | ADR-0004 当前无 `PERMITS` / `SEALED_PERMITS`。SootUp POC 也未暴露 permits，若业务需要需自定义 ASM 补读 attribute 并走 ADR-0002。 |

## 当前 POC 暴露不了或不适合由 SootUp Java worker 产出的 ADR 边

| ADR EdgeType | 原因 |
| --- | --- |
| `IMPORTS` | Java import 是源码语法，编译到 bytecode 后通常不可恢复。 |
| `DECLARES` | 需要 file-level 源码位置；单独 JAR 分析只能拿 class/package 与可选 SourceFile 文件名，无法可靠还原完整 FILE -> symbol。 |
| `EMBEDS` / `PROMOTES` / `ALIASES` / `UNDERLYING` | 这些主要服务 Go/Rust/类型别名语义，不是 Java bytecode 常规概念。 |
| `SENDS_TO` / `RECEIVES_FROM` / `SELECTS` / `DEFERS` / `PANICS_WITH` | 这些是 Go worker 语义，不适合由 Java SootUp 直接产出。 |
| `LAUNCHES` | Java virtual thread / executor 可以概念类比，但 ADR-0004 当前 notes 明确 Java new Thread / ExecutorService v1.1 暂不映射；若要支持需走 ADR 演进。 |
| `CAPTURES` | Lambda capture 在 bytecode/Jimple 中已 lowering 到 synthetic method / invokedynamic 参数，SootUp 不直接给高层 capture 边；可启发式恢复，但本 POC 未验证。 |

## 建议

- Java worker 第一阶段可稳定产出：`CONTAINS`、`DEFINES`、`CALLS`、`IMPLEMENTS`、`EXTENDS`、`CFG_NEXT`，以及签名驱动的 `ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`。
- CFG 不应沿用 POC 的 `CFG` 汇总名；进入 IR 前必须拆为 ADR-0004 canonical 的 `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH`。
- 若 Java 21 sealed 语义对检索重要，建议补一个 ASM attribute reader，SootUp v2.0.0 只负责 class/body/call/cfg 主路径。
