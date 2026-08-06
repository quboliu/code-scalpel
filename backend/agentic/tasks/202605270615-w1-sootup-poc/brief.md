# W1 Track A — SootUp Java POC

## 你的任务

写一个 **独立 Java CLI POC**（独立 Maven 项目，不接入 Code Scalpel 主仓库）验证：

1. SootUp v2.0.0 (LGPL-2.1) 能否端到端载入 spring-core 6.2.0 的 JAR
2. SootUp 能否 emit 出我们需要的边：**CONTAINS / DEFINES / CALLS / IMPLEMENTS / EXTENDS / CFG**
3. SootUp 对 Java 21 现代特性（lambda / record / sealed class / virtual threads）的支持范围

## 强约束

1. **不修改 Code Scalpel 仓库本体**。POC 放在 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/` 子目录下，是独立 Maven 工程
2. **不接 PG queue / Neo4j / IR proto**，本 POC 仅产 JSON 到 stdout
3. **不许 stub 数据 / 不许跳过失败**。如果某个 Java 21 特性 SootUp 不支持，**明确报告**
4. 全程 read-only on Code Scalpel 主代码

## 交付清单

放在 `agentic/tasks/202605270615-w1-sootup-poc/` 目录下：

1. **`sootup-poc/`** — Maven 工程
   - `pom.xml`（SootUp 2.0.0 + jackson-databind）
   - `src/main/java/.../SootUpPocCli.java`
   - 入口：`mvn package` 产 fat jar，用 `java -jar sootup-poc.jar <classpath-jar>` 跑
2. **`01-results.md`** — 实测结果，含：
   - 跑 spring-core 6.2.0 jar 的耗时 / 内存峰值
   - 每类边的 emit 数量统计
   - Java 21 特性支持矩阵（lambda / record / sealed class / virtual threads 各自能否正确处理）
   - 不能处理的 case 列举（如果有）
3. **`02-mapping-to-adr.md`** — SootUp 输出类型与 ADR-0004 词表的 mapping 草案
   - 哪些直接 1:1 对应
   - 哪些需要转换
   - 哪些 ADR 边类型 SootUp 暴露不了

## 关键技术要点

### SootUp 入口

按 SootUp 2.0.0 文档：

```java
// 创建 JavaView，加载 jar
AnalysisInputLocation inputLocation = new ArchiveBasedAnalysisInputLocation(Paths.get(jarPath), SourceType.Application);
JavaView view = new JavaView(inputLocation);

// 遍历所有 class
for (JavaSootClass cls : view.getClasses()) {
    // emit CONTAINS edges
    // 遍历 methods, fields
    for (JavaSootMethod method : cls.getMethods()) {
        // emit DEFINES edges (class → method)
        StmtGraph<?> cfg = method.getBody().getStmtGraph();
        // emit CFG edges from StmtGraph
        // emit CALLS edges from method body's InvokeStmt
    }
}

// callgraph: CHA / RTA
CallGraph cg = new ClassHierarchyAnalysisAlgorithm(view).initialize();
// or new RapidTypeAnalysisAlgorithm(view).initialize();
```

文档：https://soot-oss.github.io/SootUp/

### 测试数据

`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/internal/bootstrap/assets/spring-core-6.2.0.zip` 是已 embed 的 spring-core 源码。

POC 接受 jar 路径作输入。spring-core 的 jar 你可能需要：
1. 拉 maven central：`https://repo1.maven.org/maven2/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar`
2. 或自己 mvn compile 一下 spring-core 6.2.0 源码

### Java 21 特性测试

写 4 个 minimal Java 21 类（在 `sootup-poc/test-fixtures/`）：
- `LambdaSample.java` — 含 `Function<Integer, Integer> f = x -> x * 2`
- `RecordSample.java` — `public record Point(int x, int y) {}`
- `SealedSample.java` — `sealed interface Shape permits Circle, Square {}`
- `VirtualThreadSample.java` — `Thread.ofVirtual().start(() -> ...)`

跑 POC 对这 4 个 fixture，看 SootUp 能不能正确 emit。

## 输出格式（JSON）

```json
{
  "nodes": [
    {"id": "class:org.springframework.core.ResolvableType", "type": "CLASS", "name": "ResolvableType"},
    ...
  ],
  "edges": [
    {"source_id": "...", "target_id": "...", "type": "DEFINES"},
    {"source_id": "...", "target_id": "...", "type": "CALLS"},
    ...
  ],
  "stats": {
    "total_nodes": ...,
    "total_edges": ...,
    "edges_by_type": {"CONTAINS": ..., "DEFINES": ..., "CALLS": ..., ...},
    "java21_features": {
      "lambda": "supported|partial|unsupported",
      "record": "...",
      "sealed_class": "...",
      "virtual_thread": "..."
    }
  }
}
```

## 验收基线

- ✅ spring-core 6.2.0 跑通端到端，emit ≥ 5 类边（CONTAINS / DEFINES / CALLS / EXTENDS / IMPLEMENTS 至少 5 种全有）
- ✅ 耗时 < 10 分钟
- ✅ 4 个 Java 21 fixture 测试报告齐全
- ✅ 不依赖 jdt.ls / rust-analyzer / 其它 LSP

## 上下文

- 项目根：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel`
- 调研文档：`agentic/tasks/202605270849-static-analyzer-survey/06-research-v3.md`
- ADR-0004 词表：`docs/adr/0004-vocabulary-domain-range.yaml`
- 主 IR proto：`proto/ir/v1/analysis.proto`

完成后 return 一句话总结：SootUp 是否可用？能 emit 哪几类边？哪些 Java 21 特性挂？
