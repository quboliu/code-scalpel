# 04 验证说明

## 文档信息

- Task ID: 202605280225-v14-1-java-fallback
- 需求标题: v1.4 #1 Java 残缺源码 fallback
- 日期: 2026-05-27
- 负责人: Codex

## 1. 构建验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| SootUp worker Maven 构建 | `mvn -q -DskipTests package` | 通过 |
| Go shim 单测 | `/usr/local/go/bin/go test ./pkg/analyzer/javasoot/...` | 通过 |
| Go shim integration | `SOOTUP_WORKER_JAR=... SOOTUP_WORKER_SOURCE=... /usr/local/go/bin/go test -count=1 -tags integration ./pkg/analyzer/javasoot/...` | 通过，4.099s |

## 2. 残缺源码 fixture 验证

fixture: `agentic/tasks/202605280225-v14-1-java-fallback/test-fixtures/partial-source/Foo.java`

输入特征:

- `Foo` 引用未知 `unknown.Bar`。
- 包含 `extends Bar`、`Bar` 字段、`Bar` 参数和 `new Bar().method()` 调用。
- 无 `pom.xml`，无 build classpath。

执行:

```bash
java -jar target/sootup-worker.jar \
  --source /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-v14-java/agentic/tasks/202605280225-v14-1-java-fallback/test-fixtures/partial-source \
  --emit json > /tmp/code-scalpel-partial-source.json
jq '.stats | .total_edges, .edges_by_type' /tmp/code-scalpel-partial-source.json
```

结果:

```text
8
{
  "EDGE_TYPE_CONTAINS": 1,
  "EDGE_TYPE_EXTENDS": 1,
  "EDGE_TYPE_DEFINES": 3,
  "EDGE_TYPE_FIELD_OF_TYPE": 1,
  "EDGE_TYPE_ACCEPTS": 1,
  "EDGE_TYPE_CALLS": 1
}
```

结论:

- 满足 `total_edges >= 5`。
- 必含 `EDGE_TYPE_CONTAINS` / `EDGE_TYPE_DEFINES`。
- 一手观测显示 SootUp SourcePath 在 unresolved symbol 场景仍会触发 WALA/JDT `NullPointerException`；worker 捕获后进入 JDK AST 语法级 fallback，stdout JSON/proto 保持可用，`errors` 中记录 `sourcepath` 异常。

## 3. spring-core JAR regress 验证

fixture:

```text
~/.m2/repository/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar
```

执行:

```bash
java -jar target/sootup-worker.jar \
  --source ~/.m2/repository/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar \
  --emit json > /tmp/code-scalpel-spring-core.json
jq '.stats | (.edges_by_type | length), .total_nodes, .total_edges' /tmp/code-scalpel-spring-core.json
```

结果:

```text
14
373332
591022
```

结论:

- JAR 路径仍走 ArchiveBased。
- 14 类 edge type、373332 节点、591022 边与 v1.3.1 / Phase B2 基线一致，未 regress。

## 4. Go fallback 验证

新增 `pkg/analyzer/javasoot/analyzer_test.go` 覆盖:

- SootUp 正常 proto 输出时直接返回 SootUp 结果。
- SootUp 子进程失败时 fallback 到 registry 中的 `java-jdt`。
- SootUp 成功但 0 边时 fallback 到 registry 中的 `java-jdt`。
- 无 `java-jdt` fallback 时保留原始 SootUp error。

单测与 integration 均通过。

## 5. 已知观察

- SootUp sourcecode frontend 实际 Maven artifact 是 `org.soot-oss:sootup.java.sourcecode.frontend:2.0.0`；`org.soot-oss:sootup.java.sourcecode:2.0.0` 在 Maven Central 不存在。
- SourcePath 运行时会在当前工作目录生成 `wala.properties`，本次验证后已删除生成文件，未纳入提交范围。

## 6. 验证结论

本任务构建、Go 单测、Go integration、残缺源码症状级验证和 spring-core JAR regress 验证均通过。实现满足 v1.4 #1 最小闭环。
