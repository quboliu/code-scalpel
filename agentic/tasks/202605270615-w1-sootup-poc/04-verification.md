# 验证记录

## 构建

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| POC fat jar | `mvn package` | 通过，生成 `sootup-poc/target/sootup-poc.jar` |
| Java 21 fixtures | `javac --release 21 ... && jar --create ...` | 通过，生成 `test-fixtures/java21-fixtures.jar` |

## 运行验证

| 输入 | 命令 | 结果 |
| --- | --- | --- |
| Java 21 fixtures | `java -jar target/sootup-poc.jar test-fixtures/java21-fixtures.jar` | 通过，6 类边全有，`body_errors=0` |
| spring-core 6.2.0 | `java -jar target/sootup-poc.jar ~/.m2/.../spring-core-6.2.0.jar` | 通过，6 类边全有，`body_errors=0` |

## 实测摘要

- spring-core：2,792 ms，峰值 RSS 约 1,305,368 KiB，241,750 edges。
- Java 21 fixtures：177 ms，190 edges。
- `mvn package` 总耗时约 12.071 秒。
- 本机没有 `/usr/bin/time`，因此峰值 RSS 用 `/proc/<pid>/status` 的 `VmHWM` 采样近似取得。

## 已知验证限制

- POC 输出的 raw JSON 留在 `sootup-poc/target/`，该目录已 gitignore，不作为交付文档内容提交。
- spring-core 运行的 `java21_features` 字段对非 fixture JAR 没有判定意义；Java 21 支持矩阵以 fixture JAR 结果为准。
- SootUp sealed permits 语义未在 POC 输出中暴露，只能判定 partial。
