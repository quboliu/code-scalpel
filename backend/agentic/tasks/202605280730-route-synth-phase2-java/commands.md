# commands — Java Spring 路由合成 Phase 2

- Task ID: 202605280730-route-synth-phase2-java
- 日期: 2026-05-28
- 执行人: Codex

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' agentic/tasks/202605280730-route-synth-phase2-java/brief.md` | 阅读任务 brief | 成功，确认目标与硬约束 |
| 2 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 查看任务文档模板 | 成功 |
| 3 | `rg -n "route\|synth\|SootUp\|sootup\|proto\|Unmarshal\|Route" ...` | 搜索相关实现与参考材料 | 成功，输出较大，定位 Phase 1 与 Java worker |
| 4 | `sed -n '1,260p' .../JavaWorkerMain.java` | 阅读 Java worker 前半段 | 成功 |
| 5 | `sed -n '260,620p' .../JavaWorkerMain.java` | 阅读 Java worker 中段 | 成功 |
| 6 | `sed -n '620,1040p' .../JavaWorkerMain.java` | 阅读 Java worker 后半段 | 成功 |
| 7 | `sed -n '1,240p' .../sootup-poc/pom.xml` | 查看 SootUp 版本与 build 配置 | 成功，确认 SootUp 2.0.0 |
| 8 | `sed -n '1,260p' scripts/spike-java-e2e.sh` | 查看 Java 本地跑法参考 | 成功，发现脚本依赖 Docker，本任务不使用 |
| 9 | `sed -n '1,240p' .../verify-fastapi-routes.go` | 参考 Phase 1 Go proto verifier | 成功 |
| 10 | `find ~/.m2/repository -path '*sootup*2.0.0*.jar' -print` | 定位本地 SootUp jar | 成功 |
| 11 | `jar tf ~/.m2/.../sootup.java.core-2.0.0.jar \| rg 'Annotation\|ElementValue\|Usage'` | grep SootUp jar 中 annotation 相关 class | 成功 |
| 12 | `javap -classpath ~/.m2/... sootup.java.core.AnnotationUsage` | 确认 `AnnotationUsage` API | 成功，确认 `getAnnotation()` / `getValues()` |
| 13 | `javap -classpath ~/.m2/... sootup.java.core.AnnotationUsage$AnnotationValue` | 检查是否存在内部 AnnotationValue 类型 | 失败，类不存在；说明值直接放在 `Map<String,Object>` |
| 14 | `javap -classpath ~/.m2/... -c -p sootup.java.bytecode.frontend.conversion.AsmUtil \| sed -n '620,790p'` | 确认 annotation values 转换逻辑 | 成功，确认 array/list、nested annotation、enum constant 转换路径 |
| 15 | `javap -classpath ~/.m2/... sootup.core.jimple.common.constant.EnumConstant` | 确认 enum annotation 值 API | 成功，确认 `getValue()` |
| 16 | `find ~/.m2/repository -path '*spring-web*/*.jar' -print` | 查找本地 Spring Web jar 作为 fixture classpath | 成功，发现 Spring 5.3.31 |
| 17 | `unzip -l internal/bootstrap/assets/spring-petclinic-main.zip \| sed -n '1,120p'` | 检查 petclinic zip 内容 | 成功，确认是源码包 |
| 18 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、初始 `commands.md` | 成功 |
| 19 | `javap -classpath ~/.m2/... sootup.core.jimple.common.constant.StringConstant` | 确认 string annotation 值 API | 成功，确认 `getValue()` |
| 20 | `sed -n '1,120p' proto/ir/v1/analysis.proto` | 确认 IR enum 中已有 Method / References | 成功 |
| 21 | `apply_patch` | 修改 `JavaWorkerMain.java` 加入 Spring route synthesizer | 成功 |
| 22 | `mvn -q -DskipTests package` | 编译 Java worker | 失败；`protoc-jar-maven-plugin` 不支持 `linux-aarch_64` 内置 protoc |
| 23 | `command -v protoc` | 检查系统 protoc | 成功，路径 `/usr/bin/protoc` |
| 24 | `protoc --version` | 检查系统 protoc 版本 | 成功，`libprotoc 3.21.12` |
| 25 | `mvn -q -DskipTests -DprotocCommand=/usr/bin/protoc package` | 用系统 protoc 编译 Java worker | 成功 |
| 26 | `mkdir -p /tmp/cs-route-synth-phase2-petclinic` | 创建 petclinic 解压目录 | 成功 |
| 27 | `unzip -q -o internal/bootstrap/assets/spring-petclinic-main.zip -d /tmp/cs-route-synth-phase2-petclinic` | 解压 petclinic 源码 | 成功 |
| 28 | `rg -n "@(RequestMapping\|GetMapping\|PostMapping\|PutMapping\|DeleteMapping\|PatchMapping)" /tmp/.../src/main/java` | 检查 petclinic Spring route 注解 | 成功，发现 18 处 mapping |
| 29 | `mvn -o -q -DskipTests compile` | 离线编译 petclinic | 失败；本机 Maven cache 缺少 `spring-boot-starter-parent:4.0.3` |
| 30 | `apply_patch` | 新增最小真实 Spring fixture 与 Go verifier | 成功 |
| 31 | `mkdir -p /tmp/cs-route-synth-phase2-fixture/classes` | 创建 fixture class 输出目录 | 成功 |
| 32 | `javac -cp <spring 5.3.31 jars> -d /tmp/cs-route-synth-phase2-fixture/classes ...` | 编译真实 Spring controller fixture | 成功 |
| 33 | `javap -v -classpath /tmp/cs-route-synth-phase2-fixture/classes com.example.routes.InventoryController \| rg ...` | 验证 fixture `.class` 内真实 Spring runtime annotations | 成功 |
| 34 | `javap -v -classpath /tmp/cs-route-synth-phase2-fixture/classes com.example.routes.PetPageController \| rg ...` | 验证 fixture `.class` 内真实 Spring runtime annotations | 成功 |
| 35 | `java -jar .../target/sootup-worker.jar --source /tmp/cs-route-synth-phase2-fixture/classes --emit proto > /tmp/.../spring-ir.bin` | 用 Java worker 输出真实 IR proto | 成功，有 SLF4J provider 警告但不影响输出 |
| 36 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go run .../verify-spring-routes.go /tmp/.../spring-ir.bin` | Go `proto.Unmarshal` dump route edge | 成功，输出 8 条 route edge |
| 37 | `gofmt -w agentic/tasks/202605280730-route-synth-phase2-java/verify-spring-routes.go` | 格式化 Go verifier | 失败；默认 `PATH` 无 `gofmt` |
| 38 | `/usr/local/go/bin/gofmt -w agentic/tasks/202605280730-route-synth-phase2-java/verify-spring-routes.go` | 格式化 Go verifier | 成功 |
| 39 | `mvn -q -DskipTests -DprotocCommand=/usr/bin/protoc package` | 复跑 Java worker 编译 | 成功 |
| 40 | 并行执行 worker 输出与 Go verifier | 复跑验证 | 失败；verifier 读到尚未写完的 proto，`nodes=0 edges=0` |
| 41 | `java -jar ... --emit proto > /tmp/cs-route-synth-phase2-fixture/spring-ir.bin` | 顺序重跑 worker 输出 | 成功 |
| 42 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go run .../verify-spring-routes.go /tmp/.../spring-ir.bin` | 顺序重跑 Go route verifier | 成功，输出 8 条 route edge |
| 43 | `git status --short` | 检查工作区变更 | 成功，确认未 commit |
| 44 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并更新命令记录 | 成功 |
| 45 | `git status --short` | 收尾检查工作区范围 | 成功，仅 Java worker 与本任务目录有变更 |
| 46 | `git diff --check` | 检查 whitespace 问题 | 成功，无输出 |
| 47 | `find agentic/tasks/202605280730-route-synth-phase2-java -type f -print \| sort` | 核对本任务落盘文件 | 成功 |
| 48 | `rg -n "docker\|docker compose\|compose" ...` | 确认未新增 Docker 调用 | 成功，仅 brief 中出现禁令文本 |
