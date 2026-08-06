# 01 需求分析

## 文档信息

- Task ID: 202605271242-v1.3-phaseb2-soot-extend
- 需求标题: Phase B2 扩展 SootUp Java POC emit 边覆盖
- 日期: 2026-05-27
- 负责人: Codex

## 1. 需求背景

Phase B2 要把 SootUp Java POC 从当前低覆盖边类型提升到接近 Go baseline 的跨语言水平。Go baseline 已能稳定产出多类结构、类型、调用、数据流和 CFG 边；Java POC 需要在不改 ADR / proto / Go shim 的前提下扩展 Java fat jar 内的 emit 逻辑。

## 2. 目标与非目标

### 2.1 目标

- 在 spring-core fixture 实测中，Java SootUp POC 的 edge type count 达到至少 12 类。
- 必须包含 `CONTAINS`、`DEFINES`、`CALLS`、`IMPLEMENTS`、`EXTENDS`、`ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`、`OVERRIDES`、`READS`、`WRITES`、`CFG_NEXT`。
- 节点数不低于 241K，边数不低于 241K。
- 使用 SootUp v2.0.0 official API：`SootMethod.getParameterTypes`、`getReturnType`、`SootField.getType`、Jimple use-def 访问。
- Emit 阶段 best-effort 遵守 ADR-0004 domain / range、source out-degree strict-one 和 strong-edge no-self-loop 约束。

### 2.2 非目标

- 不修改 `pkg/analyzer/javasoot/` Go shim。
- 不修改 ADR-0004 yaml 和 `proto/ir/v1/analysis.proto`。
- 不升级 SootUp 版本。
- 不通过 properties 或伪造 edge type 凑数量。
- 不实现 Java `IMPORTS`，因为 bytecode 无法可靠恢复源码 import。

## 3. 输入与输出

### 3.1 输入

- `brief.md` 的 Phase B2 spec。
- W1 SootUp 到 ADR 映射文档。
- 当前 `JavaWorkerMain.java`。
- ADR-0004 v1.1.3 domain / range 词表。
- Go analyzer baseline 实现。

### 3.2 输出

- 修改后的 `JavaWorkerMain.java`。
- 本任务 `01` 到 `05` 交付文档和 `commands.md`。
- 验证结果：mvn package、fat jar self-test、proto edge type 计数、Go shim integration test、ADR domain/range 检查。

## 4. 影响范围

- 代码模块：`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java`。
- 构建模块：POC Maven 工程现有 `pom.xml`，不计划改动。
- 下游：Java SootUp POC fat jar 输出的 IR proto / legacy JSON。
- 不影响生产 Go shim、数据库 schema、ADR 和 proto 枚举。

## 5. 约束条件

- 必须先完成需求、现状和设计文档再改代码。
- 所有落盘文档使用新加坡中文。
- 需要实际验证，不用“构建通过”替代症状级 edge count 验证。
- 不提交 git commit，所有改动保留在 working tree。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| SootUp v2 Jimple API 与预期不一致 | READS / WRITES 或 CFG 拆分无法编译 | 中 | 先用本地 Maven 依赖和 javap / 编译错误校准 API |
| OVERRIDES 只看注解会漏无注解 override | edge count 或语义覆盖不足 | 中 | 改为遍历父类与接口超类型，按 subSignature 匹配 |
| FIELD_OF_TYPE / ACCEPTS strict-one 违反 | 写库前 validator 丢边或报错 | 低 | emit 端按 source + edge type keep-first |
| spring-core fixture 不存在 | 无法完成实测门槛 | 中 | 记录阻塞，并尽量完成构建和可用 fixture 验证 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Maven 构建 | `mvn -f .../pom.xml -DskipTests package` 通过 |
| AC-2 | spring-core fat jar self-test | proto 输出大于 1MB，节点 ≥ 241K，边 ≥ 241K |
| AC-3 | edge type 覆盖 | edge type count ≥ 12，且包含 12 个硬目标边类型 |
| AC-4 | Go shim integration | `go test -tags integration ./pkg/analyzer/javasoot/...` 通过 |
| AC-5 | ADR 合规 | 用 `ValidateEdgeWithEndpoints` 或等价检查验证 domain / range 不违反 |

## 8. 结论

本任务进入现状分析与方案设计。当前没有需要用户补充确认的范围问题；主要不确定点是本地 spring-core fixture 与 SootUp Jimple API 细节。
