# 现状分析

## 现有输入

- 任务 brief 已在 `agentic/tasks/202605270615-w1-sootup-poc/brief.md`。
- SootUp 调研上下文在 `agentic/tasks/202605270849-static-analyzer-survey/06-research-v3.md`，结论是 Java 主线候选为 SootUp，但 Java 21 特性需要 spike。
- ADR-0004 词表在 `docs/adr/0004-vocabulary-domain-range.yaml`，本 POC 需要关注结构、类型层级、调用和 CFG 相关边。
- spring-core 源码 zip 位于 `internal/bootstrap/assets/spring-core-6.2.0.zip`，但 POC 输入需要 JAR，优先从 Maven Central 拉取 `spring-core-6.2.0.jar`。

## 环境观测

- 当前仓库已有若干未跟踪任务目录，本任务不处理其它目录。
- 默认 `java` / `mvn` 指向 JDK 11。
- 本机存在 JDK 21：`/usr/lib/jvm/java-21-openjdk-arm64/bin/java`，可用于 Java 21 fixture 编译和 POC 运行。
- 本地 Maven cache 暂无 `org.soot-oss` 依赖，需要首次下载。

## 关键路径

1. Maven 工程声明 SootUp bytecode frontend、callgraph 和 Jackson。
2. CLI 通过 `ArchiveBasedAnalysisInputLocation` 和 `JavaView` 载入 JAR。
3. 遍历 `JavaSootClass`、methods、fields，产出 class/member 节点和结构边。
4. 对 concrete method body 读取 `StmtGraph`，产出 CFG 边，并扫描 invoke expressions 产出 CALLS。
5. 对 class 的 superclass/interfaces 产出 EXTENDS / IMPLEMENTS。
6. 对 fixture JAR 的已知 class/method/edge 形态计算 Java 21 支持矩阵。

## 已知问题

- SootUp callgraph 初始化需要 entry points 时，单独分析库 JAR 可能无法代表实际调用覆盖；POC 主体以 method body 中的 invoke 为 CALLS 证据。
- ADR-0004 的 CFG canonical 边是 `CFG_NEXT`、`CFG_TRUE_BRANCH`、`CFG_FALSE_BRANCH`，而用户验收用语写作 `CFG`；POC JSON 中先用汇总型 `CFG` 边，mapping 文档再说明转换到 ADR 的 CFG_*。
- Sealed class 的 `permits` 是 classfile attribute；若 SootUp v2.0.0 不暴露该 attribute，只能报告为 partial，而不是伪造 permits 语义。
