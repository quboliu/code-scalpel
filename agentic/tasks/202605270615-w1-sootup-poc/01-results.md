# SootUp Java POC 实测结果

## 结论

SootUp v2.0.0 可端到端载入 spring-core 6.2.0 JAR，并能从 bytecode/Jimple 原料 emit `CONTAINS`、`DEFINES`、`CALLS`、`IMPLEMENTS`、`EXTENDS`、`CFG` 六类 POC 边。Java 21 fixture 中 lambda、record、virtual threads 可处理；sealed class 只能确认 class/implements，`PermittedSubclasses` 语义未通过 SootUp POC 输出暴露，判定为 partial。

## 环境

- POC 位置：`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/`
- SootUp：`org.soot-oss:sootup.java.bytecode.frontend:2.0.0`、`org.soot-oss:sootup.callgraph:2.0.0`
- JSON：Jackson databind 2.17.2
- 构建命令：`mvn package`
- 运行 JDK：`/usr/lib/jvm/java-21-openjdk-arm64`
- spring-core JAR：`~/.m2/repository/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar`

## spring-core 6.2.0

运行命令：

```bash
/usr/lib/jvm/java-21-openjdk-arm64/bin/java \
  -jar target/sootup-poc.jar \
  ~/.m2/repository/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar
```

结果：

| 指标 | 数值 |
| --- | ---: |
| CLI 内部耗时 | 2,792 ms |
| 外部采样峰值 RSS | 1,305,368 KiB（约 1,275 MiB） |
| JVM used memory 结束值 | 653,313,528 bytes（约 623 MiB） |
| class/interface/enum 节点数 | 1,594 |
| total nodes | 117,297 |
| total edges | 241,750 |
| method body 解析错误 | 0 |

边统计：

| EdgeType | 数量 |
| --- | ---: |
| CONTAINS | 102,194 |
| DEFINES | 12,112 |
| CALLS | 22,527 |
| IMPLEMENTS | 394 |
| EXTENDS | 1,245 |
| CFG | 103,278 |

验收判断：

- 端到端载入：通过。
- 至少 5 类边全有：通过，六类边都有。
- 耗时 < 10 分钟：通过，约 2.8 秒。
- 不依赖 LSP：通过，只使用 SootUp + Jackson。

## Java 21 fixtures

fixture JAR：`sootup-poc/test-fixtures/java21-fixtures.jar`，由 JDK 21 `javac --release 21` 编译。

边统计：

| EdgeType | 数量 |
| --- | ---: |
| CONTAINS | 81 |
| DEFINES | 22 |
| CALLS | 23 |
| IMPLEMENTS | 2 |
| EXTENDS | 8 |
| CFG | 54 |

支持矩阵：

| 特性 | 判定 | 证据 | 限制 |
| --- | --- | --- | --- |
| lambda | supported | 载入 `LambdaSample`，可见 `lambda$run$0` synthetic method，emit `InvokeDynamic`、`Function.apply`、lambda body CALLS 与 CFG | invokedynamic 目标以 `sootup.dummy.InvokeDynamic` 表示，需要后续转换策略 |
| record | supported | 载入 `RecordSample$Point`，emit `EXTENDS java.lang.Record`，可见 `x/y` fields、accessors、`equals/hashCode/toString` | record 仍以 `CLASS` 输出，record 语义需作为属性补充 |
| sealed class | partial | 载入 `SealedSample$Shape/Circle/Square`，emit `Circle/Square IMPLEMENTS Shape` | fixture classfile 有 `PermittedSubclasses` attribute，但 SootUp POC 输出未暴露 permits 列表 |
| virtual threads | supported | 载入 `VirtualThreadSample`，emit `Thread.ofVirtual()`、`Thread$Builder$OfVirtual.start(...)`、lambda body CALLS | virtual thread 是 JDK API 调用，不是独立 bytecode construct |

## 不能完整处理的 case

- Sealed class 的 `PermittedSubclasses` attribute：JDK `javap -v` 能看到该 attribute，但 SootUp v2.0.0 的 `JavaSootClass` 常规 API 没有在本 POC 中暴露 permits 语义，因此只能报告 partial。
- Lambda / record 的部分语义被 lowering 到 `sootup.dummy.InvokeDynamic`：SootUp 能载入和构建 body/CFG，但高层语义需要 Code Scalpel worker 后续转换。

## 参考

- SootUp JavaView API：<https://soot-oss.github.io/SootUp/apidocs/sootup/java/core/views/JavaView.html>
- SootUp Analysis Input 文档：<https://soot-oss.github.io/SootUp/develop/analysisinput/>
- Maven Central SootUp bytecode frontend 2.0.0：<https://repo1.maven.org/maven2/org/soot-oss/sootup.java.bytecode.frontend/2.0.0/>
