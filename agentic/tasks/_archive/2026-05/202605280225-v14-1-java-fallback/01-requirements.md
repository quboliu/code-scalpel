# 01 需求分析

## 文档信息

- Task ID: 202605280225-v14-1-java-fallback
- 需求标题: v1.4 #1 Java 残缺源码 fallback
- 日期: 2026-05-27
- 负责人: Codex
- 关联需求/工单: brief.md

## 1. 需求背景

### 1.1 业务背景

Code Scalpel Java 分析在 v1.3.1 已能稳定处理 JAR / bytecode，但用户也会上传未 build 的 Maven / Gradle 源码目录或裸 `.java` 片段。这类输入通常缺少三方 classpath，严格 javac 编译会失败，导致 Java 图谱为空或分析失败。

### 1.2 触发原因

现有 SootUp worker 的 source 路径优先使用 `OTFCompileAnalysisInputLocation`，它依赖完整编译 classpath；当源码引用未知类型时，SootUp 无法继续 emit 足够 IR。需要在 OTF 前增加更容忍的 JDT SourcePath 输入位置，并在 Go shim 层把 SootUp 失败或 0 边结果兜底到现有 `java-jdt` analyzer。

### 1.3 当前痛点

- 未 build 源码和裸 `.java` 文件容易因 unresolved symbol 出 0 边。
- 现有 `java-jdt` analyzer 已能容忍残缺源码，但 `java-sootup` 路由不会自动调用它。
- JAR / bytecode 是当前最稳路径，不能因源码 fallback 改动而退化。

## 2. 目标与非目标

### 2.1 目标

- 在 `JavaWorkerMain.inputLocation()` 中加入 `JavaSourcePathAnalysisInputLocation`，并置于 OTF 之前。
- 为 SootUp Java worker 增加必要 Maven 依赖。
- 在 `pkg/analyzer/javasoot/analyzer.go` 中拆出 SootUp subprocess 执行逻辑，并在失败或无边结果时 fallback 到 `java-jdt`。
- 增加残缺源码 fixture：`Foo.java` 引用未知 `Bar`。
- 验证残缺源码输出不少于 5 条类边，且 spring-core JAR 路径保持 14 条类边预期。

### 2.2 非目标

- 不调整 `cpg-to-ir.sc` 或其它语言 analyzer。
- 不重写 `java-jdt` emit 逻辑。
- 不改变 Java router 的优先级，只增强 `java-sootup` 自身容错。
- 不在本任务中提交 Git commit。

## 3. 输入与输出

### 3.1 输入

- 用户输入: Java 源码目录、裸 `.java` 文件目录、JAR / WAR、bytecode root。
- 系统输入: SootUp worker fat jar、Go analyzer registry、现有 `java-jdt` analyzer。
- 依赖输入: SootUp v2.0.0 `sootup.java.sourcecode.frontend` 模块、JDK、可选 jdt.ls runtime。

### 3.2 输出

- 页面/接口输出: 分析服务返回 Java IR 图谱。
- 数据输出: `AnalysisResult` 中的 nodes、edges、metrics。
- 日志/指标输出: SootUp stderr 保留日志；fallback 时记录 fallback 原因和 jdt.ls 失败原因。

## 4. 影响范围

### 4.1 涉及模块

- `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/`
- `pkg/analyzer/javasoot/`
- `pkg/analyzer/javajdt/` 作为 fallback 目标，不直接改业务逻辑。

### 4.2 涉及接口

- Go analyzer `Analyze(ctx, rootDir)` 行为增强：SootUp 失败或无边时可能返回 `java-jdt` 结果。

### 4.3 涉及配置

- SootUp worker Maven 依赖增加 `sootup.java.sourcecode.frontend`。

### 4.4 涉及数据/存储

- 无数据库结构变更。

### 4.5 涉及部署/运维

- worker fat jar 构建产物会包含 sourcecode frontend 依赖；运行入口和镜像命令不变。

## 5. 约束条件

- 技术约束: JAR / bytecode 路径必须保持优先；fallback 不得制造 Go import cycle；fallback 无可用 jdt.ls 时仍返回原始 SootUp 错误或部分结果。
- 时间约束: 本任务只完成 v1.4 #1 的最小闭环。
- 兼容性约束: `java-sootup` registry key、CLI 参数和 proto 输出格式不变。
- 安全/权限约束: 不引入外部服务；不修改生产鉴权、部署脚本、数据库。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| SootUp sourcecode constructor/API 与 spec 不完全一致 | Java worker build 失败 | 中 | 通过本地 Maven 编译验证并按 v2.0.0 实际 API 调整 |
| SourcePath 对 unresolved symbol 触发 WALA/JDT 异常 | 残缺源码边数不足或 worker 非 0 | 中 | worker 内对 SourcePath 崩溃/0 类结果启用 JDK AST 语法级 fallback；Go shim 再 fallback 到 `java-jdt` |
| fallback 直接访问全局 registry 导致测试污染 | Go 单测不稳定 | 中 | 仅通过现有 registry 获取 `java-jdt`，测试覆盖失败/0 边路径 |
| JAR 路径被 SourcePath 抢走 | spring-core JAR regress | 低 | 保持 ArchiveBased 和 bytecode root 在源码检测之前 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Java worker Maven 构建 | `mvn package` 通过 |
| AC-2 | 残缺源码 worker 输出 | `partial-source` fixture 实测 `total_edges >= 5`，且包含 `CONTAINS` / `DEFINES` |
| AC-3 | JAR 路径不退化 | spring-core JAR 实测 14 条类边 |
| AC-4 | Go shim fallback | SootUp 失败或 0 边时可 fallback 到 `java-jdt`；无 fallback 时保留原错误/部分结果 |
| AC-5 | Go 测试 | `go test ./pkg/analyzer/javasoot/...` 通过 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: SootUp v2.0.0 sourcecode frontend 的 Maven 坐标和 constructor 签名。
- 是否存在阻塞: 暂无。
