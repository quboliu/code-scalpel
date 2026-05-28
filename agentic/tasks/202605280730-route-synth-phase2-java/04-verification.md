# 04 部署与验证 — Java Spring 路由合成 Phase 2

## 文档信息

- Task ID: 202605280730-route-synth-phase2-java
- 日期: 2026-05-28
- 执行人: Codex
- 部署环境: 本地 worktree；未运行 Docker；未做部署

## 1. SootUp API 验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| `AnnotationUsage` API | `javap -classpath ~/.m2/.../sootup.java.core-2.0.0.jar sootup.java.core.AnnotationUsage` | 通过，确认 `getAnnotation()` 返回 `ClassType`，`getValues()` 返回 `Map<String,Object>` |
| annotation value 转换 | `javap -classpath ~/.m2/.../sootup.java.bytecode.frontend-2.0.0.jar:... -c -p sootup.java.bytecode.frontend.conversion.AsmUtil` | 通过，确认数组转 `List`，enum 转 `EnumConstant`，普通值经 `ConstantUtil.fromObject` |
| enum API | `javap -classpath ~/.m2/.../sootup.core-2.0.0.jar sootup.core.jimple.common.constant.EnumConstant` | 通过，确认可用 `getValue()` 读取 `GET` / `POST` |

## 2. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Java worker package | `mvn -q -DskipTests package` | 失败 | `protoc-jar-maven-plugin` 不支持本机 `linux-aarch_64` 内置 protoc |
| Java worker package | `mvn -q -DskipTests -DprotocCommand=/usr/bin/protoc package` | 通过 | 使用系统 `protoc 3.21.12` 生成 Java proto 源 |
| Go verifier 格式化 | `gofmt -w .../verify-spring-routes.go` | 失败 | 默认 `PATH` 无 `gofmt` |
| Go verifier 格式化 | `/usr/local/go/bin/gofmt -w .../verify-spring-routes.go` | 通过 | 使用本机 Go 安装路径 |

## 3. 真实 Spring `.class` 素材

优先尝试 petclinic：

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 解压 petclinic | `unzip -q -o internal/bootstrap/assets/spring-petclinic-main.zip -d /tmp/cs-route-synth-phase2-petclinic` | 成功 |
| 离线编译 petclinic | `mvn -o -q -DskipTests compile` | 失败，本机 Maven cache 缺少 `org.springframework.boot:spring-boot-starter-parent:pom:4.0.3` |

因此按 brief fallback 使用最小真实 Spring controller fixture：

- 源码：`agentic/tasks/202605280730-route-synth-phase2-java/fixtures/spring/src/main/java/com/example/routes/`
- Spring jar 来源：本地 Maven cache 的 Spring 5.3.31：
  - `spring-web-5.3.31.jar`
  - `spring-context-5.3.31.jar`
  - `spring-core-5.3.31.jar`
  - `spring-beans-5.3.31.jar`
  - `spring-jcl-5.3.31.jar`
- 编译命令：`javac -cp <spring jars> -d /tmp/cs-route-synth-phase2-fixture/classes ...`
- 编译结果：`InventoryController.class` 与 `PetPageController.class`

`javap -v` 确认 `.class` 里存在真实 `RuntimeVisibleAnnotations`：

```text
InventoryController:
RuntimeVisibleAnnotations:
  org.springframework.web.bind.annotation.GetMapping(value=["/{sku}"])
  org.springframework.web.bind.annotation.PostMapping(value=["/items"])
  org.springframework.web.bind.annotation.RequestMapping(
    path=["/search","/lookup"]
    method=[...RequestMethod;.GET,...RequestMethod;.POST])
  org.springframework.web.bind.annotation.RestController
  org.springframework.web.bind.annotation.RequestMapping(value=["/api/inventory"])

PetPageController:
RuntimeVisibleAnnotations:
  org.springframework.web.bind.annotation.GetMapping(value=["/pets/{petId}/edit"])
  org.springframework.web.bind.annotation.PostMapping(value=["/pets/{petId}/edit"])
  org.springframework.stereotype.Controller
  org.springframework.web.bind.annotation.RequestMapping(value=["/owners/{ownerId}"])
```

## 4. 集成验证

| 场景 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Java worker 输出 IR proto | `java -jar .../target/sootup-worker.jar --source /tmp/cs-route-synth-phase2-fixture/classes --emit proto > /tmp/cs-route-synth-phase2-fixture/spring-ir.bin` | 通过 | SLF4J 无 provider 警告，不影响输出 |
| Go proto.Unmarshal 验证 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go run .../verify-spring-routes.go /tmp/cs-route-synth-phase2-fixture/spring-ir.bin` | 通过 | 输出 8 条 route edge |

曾把 worker 输出与 Go verifier 并行执行一次，verifier 读到尚未写完的 `/tmp/.../spring-ir.bin`，输出 `nodes=0 edges=0` 后失败；改为顺序执行后通过。该失败属于验证编排错误，已记录在 commands。

## 5. 真实 route_path -> handler edge dump

```text
language=java nodes=67 edges=105 route_edges=8
GET /api/inventory/lookup -> search (<com.example.routes.InventoryController: java.lang.String search(java.lang.String)>) source=com.example.routes.InventoryController
GET /api/inventory/search -> search (<com.example.routes.InventoryController: java.lang.String search(java.lang.String)>) source=com.example.routes.InventoryController
GET /api/inventory/{sku} -> show (<com.example.routes.InventoryController: java.lang.String show(java.lang.String)>) source=com.example.routes.InventoryController
GET /owners/{ownerId}/pets/{petId}/edit -> editForm (<com.example.routes.PetPageController: java.lang.String editForm()>) source=com.example.routes.PetPageController
POST /api/inventory/items -> create (<com.example.routes.InventoryController: java.lang.String create(java.lang.String)>) source=com.example.routes.InventoryController
POST /api/inventory/lookup -> search (<com.example.routes.InventoryController: java.lang.String search(java.lang.String)>) source=com.example.routes.InventoryController
POST /api/inventory/search -> search (<com.example.routes.InventoryController: java.lang.String search(java.lang.String)>) source=com.example.routes.InventoryController
POST /owners/{ownerId}/pets/{petId}/edit -> update (<com.example.routes.PetPageController: java.lang.String update()>) source=com.example.routes.PetPageController
```

## 6. 覆盖结论

- 已覆盖 `@GetMapping` / `@PostMapping`。
- 已覆盖类级 `@RequestMapping` + 方法级 mapping path 拼接。
- 已覆盖方法级 `@RequestMapping(path={...}, method={GET,POST})` 的多 path、多 method 展开。
- 已验证 source 为 Class 节点，target 为真实 Method 节点。
- 未运行 Docker / Docker Compose。
- 未做部署；镜像重建与部署级验证按 brief 交由 Claude 在主仓库执行。
