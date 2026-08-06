# Joern CPG → ADR-0004 词表 mapping

本文档基于 spring-core 6.2.0（Java）+ tokio 1.41.0（Rust）+ cpp-mini（C）三 fixture 实测的 CPG schema。

## 1:1 直接对应（**易**）

| Joern EdgeKind | ADR-0004 EdgeType | 工作量 |
|---|---|---|
| `CONTAINS` | CONTAINS | 易（同名同义） |
| `CALL` | CALLS | 易 |
| `IMPORTS` | IMPORTS | 易（仅 cpp 实测，spring-core/tokio 出现的是 IMPORT 节点而非边） |
| `CFG` | CFG_NEXT | 易（Joern 不区分 TRUE/FALSE，只有 tokio 的 rust2cpg 有 CONDITION/TRUE_BODY/FALSE_BODY 子集） |
| `BINDS` | DEFINES（部分） | 中（Joern BINDS 含 method-to-MEMBER 绑定，需过滤） |

## 需要 schema 转换（**中**）

| Joern EdgeKind | ADR-0004 处置 | 转换策略 |
|---|---|---|
| `AST` | CONTAINS / DECLARES（粗） | AST 父子非 1:1 对应 CONTAINS；需识别 TYPE_DECL→METHOD / METHOD→PARAM 等情景做语义转换 |
| `REACHING_DEF` | READS / WRITES | dataflow 边方向需配合 IDENTIFIER 节点的 def/use 标签确定 READS 还是 WRITES |
| `EVAL_TYPE` | FIELD_OF_TYPE / ACCEPTS / RETURNS | EVAL_TYPE 是节点→类型，需识别 source 节点角色（METHOD_PARAMETER_IN→ACCEPTS，METHOD_RETURN→RETURNS，MEMBER→FIELD_OF_TYPE） |
| `ARGUMENT` | （properties）or ACCEPTS at callsite | callsite 实参，与 ACCEPTS（参数声明）不同；建议作 properties 不发独立边 |
| `RECEIVER` | 合并进 CALLS properties | this/method receiver，合并进 CALLS 边的 receiver_id property |
| `REF` | REFERENCES（v1.2 新边）| 通用引用，建议新增 ADR REFERENCES 边类型（Kythe `ref` 对应） |
| `CDG`（控制依赖）| 暂忽略 / properties | 程序分析中间产物，ADR-0004 当前不暴露 |
| `POST_DOMINATE` / `DOMINATE` | **过滤掉** | 分析内部数据，对图谱无价值 |
| `PARAMETER_LINK` | **过滤掉** | CPG 内部 in→out 链接，非语义 |
| `SOURCE_FILE` | CONTAINS（file → method/class）| 已有 ADR 关系 |

## ADR-0004 有但 Joern 不出（**Joern 弱项**）

| ADR EdgeType | Joern 不支持原因 |
|---|---|
| IMPLEMENTS | tokio 实测无；spring-core CPG 内 BINDS 含 implements 信息但需 query 推导 |
| EXTENDS | 同上，需从 TYPE_DECL.inheritsFromTypeFullName 推导 |
| EMBEDS | Rust trait bounds / Java embedded class 都没 |
| TYPE_PARAM_OF | 模板参数 / Java generic 在 TYPE_DECL.aliasTypeFullName 内 |
| LAUNCHES / DEFERS / SENDS_TO / RECEIVES_FROM / SELECTS / CAPTURES | Go 协程/channel 专属，Joern 不分析 Go |

## 跨 fixture 边类型覆盖率

| ADR EdgeType | Java (spring-core) | Rust (tokio) | C (cpp-mini) |
|---|---|---|---|
| CONTAINS | ✅ 207K | ✅ 通过 AST | ✅ 通过 AST |
| CALLS | ✅ 73K | 部分（隐含在 ARGUMENT/RECEIVER） | 部分 |
| CFG_NEXT | ✅ 193K | ⚠️ 仅 condition/true_body/false_body | ⚠️ 无 |
| READS/WRITES | ✅ 508K REACHING_DEF | ⚠️ 711 条（少）| ⚠️ 7 条 |
| IMPORTS | ⚠️ 节点存在边没单独 emit | ⚠️ 同 | ✅ 6 条 |
| IMPLEMENTS | ⚠️ 需 query 推导 | ❌ 不出 | ❌ 不出 |
| EXTENDS | ⚠️ 需 query 推导 | ❌ | ❌ |
| FIELD_OF_TYPE | ✅ 通过 EVAL_TYPE | ⚠️ 弱 | ⚠️ 弱 |
| ACCEPTS | ✅ 通过 EVAL_TYPE | ⚠️ 弱 | ⚠️ 弱 |
| RETURNS | ✅ 通过 EVAL_TYPE | ⚠️ 弱 | ⚠️ 弱 |
| DEFINES | ✅ 通过 BINDS | ⚠️ 弱 | ⚠️ 弱 |

总计 **8-10 类 ADR 边可从 Joern Java CPG 推导**；Rust 仅 ~5 类；C 仅 ~5 类。

## 实施工作量估算

| 项 | 估算 |
|---|---|
| 写 CPG → IR proto 转换器（Scala 脚本 in Joern shell） | 1-2 周 |
| 解决 joern-export 不稳定问题（绕 joern-export 用 script） | 已验证可行，本任务已用 |
| 维护：每次 Joern v4.x → v4.y bump 时检查 CPG schema 兼容 | 持续小工作量 |
| 集成进 Code Scalpel：写 worker-joern 容器 + IR JSON 输出 | 1 周 |

## 结论摘要

- Joern CPG schema 与 ADR-0004 **结构相同**，但 **EdgeKind 命名 + 粒度差异较大**，需要中等工作量的转换层
- Joern **Java frontend 不稳定**（joern-export 在 lambda/method ref 触发 NPE）—— 但可用 Joern script 直接读 CPG 绕开
- Joern **Rust frontend 比预期强**（tokio 跑通），**但边类型不如 Java 完整**
- Joern **C/C++ frontend 边类型少**（cpp-mini 仅 6 类），不是首选 C/C++ 路线

详细决策见 `03-decision.md`。
