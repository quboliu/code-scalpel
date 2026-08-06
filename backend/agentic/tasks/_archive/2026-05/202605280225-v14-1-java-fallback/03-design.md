# 03 方案设计

## 文档信息

- Task ID: 202605280225-v14-1-java-fallback
- 需求标题: v1.4 #1 Java 残缺源码 fallback
- 日期: 2026-05-27
- 负责人: Codex

## 1. 设计目标

- 源码目录优先使用容忍 unresolved symbol 的 `JavaSourcePathAnalysisInputLocation`。
- SootUp worker 失败或 0 边时自动降级到 `java-jdt`。
- 保持 JAR / bytecode root 行为不变。
- 验证残缺源码和 spring-core JAR 两条关键症状路径。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅在 Java worker 中将 OTF 替换为 SourcePath | 改动小，残缺源码可改善 | SourcePath 失败时 Go 层仍无兜底；不满足完整 fallback chain | 否 |
| B | Java worker 加 SourcePath，Go shim 加 jdt.ls fallback | 覆盖 worker 失败、0 边、源码容忍三类问题；不改 router API | 需要补测试并小心 registry fallback 行为 | 是 |
| C | router 层把 `java-sootup` 和 `java-jdt` 包成组合 analyzer | fallback 更集中 | 改动面较大，影响 worker 路由测试和上层行为 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `JavaWorkerMain` import `sootup.java.frontend.inputlocation.JavaSourcePathAnalysisInputLocation`。
- `inputLocation()` 对目录输入保持顺序：单 archive、bytecode root、source root、OTF java files、PathBased。
- 新增 `javaSourceRoots()`：优先返回标准 `src/main/java`、`src/java`；否则当输入目录本身含主干 `.java` 时返回输入目录。继续复用现有 test / generated source 排除规则。
- Java worker 判断 `fileExtension` 时把 SourcePath 也视为 `.java`。
- SourcePath 在 SootUp v2.0.0 遇 unresolved symbol 可触发 WALA/JDT NPE；worker 捕获 SourcePath 崩溃或 0 类结果后，用 JDK compiler Tree API 做语法级 fallback，至少 emit package/class/extends/field/method/param/call 边。
- `pom.xml` 增加 `sootup.java.sourcecode.frontend` 依赖。
- Go shim 将 subprocess 逻辑拆为 `runSootup()`；`Analyze()` 负责 fallback 链。
- `hasSootupEdges()` 以 metrics 或实际 edges 非空判断 SootUp 是否有效，防止 0 边伪成功。
- `fallbackToJDT()` 从 `analyzer.DefaultRegistry.Get("java-jdt")` 获取 analyzer；若不存在或失败，则按原 SootUp 结果/错误返回。

### 3.2 选择理由

- SourcePath 在 worker 内部优先处理源码，可让 SootUp 仍作为首选高保真 analyzer。
- Go shim fallback 兜住 worker 异常和 0 边，符合用户上传残缺源码时“有图优先”的产品目标。
- 不修改 router 和 `java-jdt` 内部，影响范围最小。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `JavaWorkerMain.java` | 增加 SourcePath input location、source root 搜索和 SourcePath 失败时的 JDK AST 语法级 fallback |
| 配置 | `pom.xml` | 增加 SootUp sourcecode frontend 依赖 |
| 代码 | `pkg/analyzer/javasoot/analyzer.go` | 拆 subprocess，增加 fallback chain |
| 测试 | `pkg/analyzer/javasoot/analyzer_test.go` | 覆盖成功、失败 fallback、0 边 fallback、无 fallback 保留错误 |
| Fixture | `test-fixtures/partial-source/Foo.java` | 残缺源码症状级验证 |
| 文档 | `01-05 + commands.md` | 记录分析、设计、验证和闭环 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: `Analyzer.Analyze(ctx, rootDir)` 无签名变更。
- 请求: 无变更。
- 响应: 当 SootUp 失败或 0 边时，返回结果可能来自 `java-jdt`，`AnalyzerVersion` 可体现 `javajdt`。
- 兼容性: 向后兼容；上层仍通过 `java-sootup` key 调用。

### 5.2 数据结构变更

- 无 proto 或数据库结构变更。

### 5.3 配置变更

- SootUp worker Maven dependency 增加 `org.soot-oss:sootup.java.sourcecode.frontend:${sootup.version}`。

## 6. 兼容性影响

- 向后兼容: JAR / WAR 和 bytecode root 路径保持原优先级。
- 前端兼容: IR schema 不变。
- 数据兼容: 已入库图谱不迁移。
- 部署兼容: worker jar 需重新构建；运行参数不变。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| SourcePath API 差异 | Java build 失败 | 以本地 Maven 编译为准修正 | Maven 编译日志 |
| SourcePath unresolved symbol NPE | JavaWorkerMain 直接运行残缺源码失败 | 捕获 SourcePath 失败并转 JDK AST 语法级 fallback | fixture 边类型和 errors 中 sourcepath 记录 |
| fallback 隐藏 SootUp 失败 | 诊断难度增加 | fallback 时 `log.Printf` 记录原因 | worker / service logs |
| jdt.ls 不可用 | 仍可能失败 | jdt fallback 失败时返回原始 SootUp 结果/错误 | Analyze error 和 fallback 日志 |
| Source root 误选测试源码 | 编译/分析噪音 | 复用 `isExcludedSourcePath`，优先标准主源码目录 | fixture 和真实项目烟测 |

## 8. 回滚方案

### 8.1 回滚条件

- spring-core JAR 类边数量回退。
- Java worker 无法稳定构建。
- fallback 导致 Go worker 测试或生产路由异常。

### 8.2 回滚步骤

1. 移除 Java worker SourcePath import、依赖和 `javaSourceRoots()` 调用。
2. 恢复 `SootupAnalyzer.Analyze()` 直接调用 subprocess 的行为。
3. 移除新增 fallback 单测和 partial-source fixture。

### 8.3 回滚影响

- 回到 v1.3.1 行为：JAR / bytecode 稳定，但残缺源码仍可能 0 边或失败。

## 9. 验证方案

### 9.1 构建验证

- 在 `sootup-poc` 中执行 `mvn package`。

### 9.2 测试验证

- 执行 `go test ./pkg/analyzer/javasoot/...`。
- 使用 mock subprocess 覆盖 Go fallback 行为。

### 9.3 冒烟验证

- `partial-source` fixture 跑 Java worker，检查总边数不少于 5，且包含 `CONTAINS` / `DEFINES`。
- spring-core JAR 跑 Java worker，检查类边保持 14。

### 9.4 监控观察点

- `java-sootup fallback to java-jdt` 日志数量。
- Java 分析结果的 `metrics.total_edges` 和 `metrics.edges_by_type`。
- jdt.ls 初始化和 shutdown 非致命日志。

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Java SootUp worker、Go SootUp shim、相关测试/fixture/文档。
- 需补充事项: 若本地缺 spring-core JAR，需要先定位既有验证 fixture 或记录不可验证原因。
