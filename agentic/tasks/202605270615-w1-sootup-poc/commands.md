# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `find agentic/tasks/202605270615-w1-sootup-poc ...` | 查看任务目录现状 | 成功，目录内已有 `brief.md` 与 `codex-output.log` |
| 2 | `sed -n '1,220p' docs/adr/0004-vocabulary-domain-range.yaml` | 阅读 ADR-0004 词表前半段 | 成功 |
| 3 | `find agentic/tasks/202603100322-_template ... && sed .../commands.md` | 查找任务模板与 commands 模板 | 部分失败：模板目录无 `commands.md` |
| 4 | `sed -n '1,220p' agentic/tasks/202605270849-static-analyzer-survey/06-research-v3.md` | 阅读 SootUp 调研上下文 | 成功 |
| 5 | `web.search SootUp 2.0.0 JavaView ArchiveBasedAnalysisInputLocation...` | 查官方 API 文档与 Maven 坐标 | 成功，确认 JavaView/API docs 与 2.0.0 artifacts |
| 6 | `sed -n '1,220p' agentic/tasks/202605270615-w1-sootup-poc/brief.md` | 阅读任务 brief | 成功 |
| 7 | `sed -n '220,520p' docs/adr/0004-vocabulary-domain-range.yaml` | 阅读 ADR-0004 CFG 与其它边定义 | 成功 |
| 8 | `git status --short` | 查看工作区状态，避免覆盖无关改动 | 成功，存在其它未跟踪任务目录 |
| 9 | `java -version && mvn -version` | 确认 Java/Maven 环境 | 成功，默认 JDK 11、Maven 3.9.11 |
| 10 | `find /home/quboliu/.local /usr/lib/jvm -maxdepth 4 -type f -name java ...` | 查找 JDK 21 | 成功，发现 `/usr/lib/jvm/java-21-openjdk-arm64/bin/java` |
| 11 | `find ~/.m2/repository/org/soot-oss ...` | 查看本地 SootUp cache | 成功，暂无本地依赖 |
| 12 | `find . -path './.git' -prune -o -name 'pom.xml' -print ...` | 查找仓库 Maven 工程参考 | 失败含权限提示：`deployments/.data` 下部分目录不可读 |
| 13 | `web.search SootUp 2.0.0 Maven sootup.java.bytecode.frontend...` | 查 SootUp Maven artifacts | 成功，确认 `sootup.java.bytecode.frontend` 与 `sootup.callgraph` 2.0.0 |
| 14 | `mvn -q dependency:get -Dartifact=org.soot-oss:sootup.java.bytecode.frontend:2.0.0 -Dtransitive=true` | 拉取 SootUp bytecode frontend 依赖 | 失败：Maven Central 连接超时，后续构建重试成功 |
| 15 | `mvn -q dependency:get -Dartifact=org.soot-oss:sootup.callgraph:2.0.0 -Dtransitive=true` | 拉取 SootUp callgraph 依赖 | 成功 |
| 16 | `jar tf ~/.m2/repository/org/soot-oss/...` | 查看 SootUp jar 内 class | 成功 |
| 17 | `javap -classpath ... sootup.java.core.JavaSootClass ...` | 校准 SootUp 2.0.0 实际 API | 成功 |
| 18 | `mvn package` | 构建 POC fat jar | 成功，生成 `target/sootup-poc.jar` |
| 19 | `javac --release 21 ... && jar --create ...` | 编译 Java 21 fixtures | 成功，生成 `test-fixtures/java21-fixtures.jar` |
| 20 | `/usr/bin/time -v java -jar target/sootup-poc.jar test-fixtures/java21-fixtures.jar` | 尝试带峰值内存运行 fixture | 失败：本机无 `/usr/bin/time` |
| 21 | `command -v time; ls -l /usr/bin/time /bin/time` | 确认 time 工具可用性 | 成功，仅有 shell 内置 `time` |
| 22 | `time java -jar target/sootup-poc.jar test-fixtures/java21-fixtures.jar > target/java21-fixtures-output.json` | 运行 Java 21 fixture 分析 | 成功，6 类边全有，`body_errors=0` |
| 23 | `jq '.stats, .errors[0:10]' target/java21-fixtures-output.json` | 汇总 fixture 结果 | 成功 |
| 24 | `mvn -q dependency:get -Dartifact=org.springframework:spring-core:6.2.0 -Dtransitive=false` | 下载 spring-core 6.2.0 JAR | 成功 |
| 25 | `java -jar target/sootup-poc.jar ~/.m2/.../spring-core-6.2.0.jar` + `/proc/<pid>/status` 采样 | 运行 spring-core 分析并采样峰值 RSS | 成功，2,792 ms，峰值 RSS 约 1,305,368 KiB |
| 26 | `jq '.stats, (.errors | length), .errors[0:5]' target/spring-core-output.json` | 汇总 spring-core 结果 | 成功，241,750 edges，`body_errors=0` |
| 27 | `jq -r '.edges[] | .type' target/spring-core-output.json | sort | uniq -c` | 校验 spring-core edge 类型数量 | 成功，6 类边全有 |
| 28 | `jar tf test-fixtures/java21-fixtures.jar` | 校验 fixture JAR 内容 | 成功 |
| 29 | `javap -classpath test-fixtures/java21-fixtures.jar -v 'pocfixtures.SealedSample$Shape' ...` | 验证 sealed fixture 的 `PermittedSubclasses` attribute 存在 | 成功，classfile 有 attribute |
| 30 | `jq ... target/java21-fixtures-output.json` | 核对 sealed implements 与 record extends 证据 | 成功 |
| 31 | `git status --short agentic/tasks/202605270615-w1-sootup-poc` | 查看本任务工作区状态 | 成功，任务目录为未跟踪 |
| 32 | `mvn package -q` | 交付前复核 POC 构建 | 成功 |
| 33 | `find agentic/tasks/202605270615-w1-sootup-poc -maxdepth 4 -type f` | 复核交付目录文件 | 成功 |
| 34 | `git status --short --ignored agentic/tasks/202605270615-w1-sootup-poc` | 确认 `target/` 与 fixture 构建产物被忽略 | 成功，构建产物显示为 ignored |
| 35 | `git add ... && git diff --cached --stat` | 只暂存本任务 POC 与交付文档，排除既有 log 和构建产物 | 成功 |
| 36 | `git commit -m "chore(sootup): 新增 SootUp Java POC" ...` | 创建任务提交 | 成功，后续补录命令记录后执行过 amend |
| 37 | `git push origin main` | 推送任务提交 | 成功，远端提示仓库大小写位置已迁移，但 push 已完成 |
