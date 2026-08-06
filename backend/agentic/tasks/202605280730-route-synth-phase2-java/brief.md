# Route synthesizer Phase 2：Java Spring（@RequestMapping / @GetMapping 等）

> Phase 1（Python FastAPI）已 land（task 202605280225-v14-3-route-synthesizer），
> 在 cpg-to-ir.sc 里识别 `@app.get` 等，emit File→handler 的 REFERENCES 边带
> route_method/route_path properties。本任务把同样能力扩到 **Java Spring**。

---

## 0. 背景与可行性

- Java worker 走 **SootUp**（`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java`），只吃 **bytecode (.class)**。
- Spring 的 `@RequestMapping`/`@GetMapping`/`@PostMapping`/`@PutMapping`/
  `@DeleteMapping`/`@PatchMapping`/`@RestController`/`@Controller` 都是
  `@Retention(RUNTIME)`，**在 .class 字节码里存在**，SootUp 可读 runtime-visible
  annotation（`sootClass.getAnnotations()` / method 的 annotations）。
- **真实样例**：仓库已有 `internal/bootstrap/assets/spring-petclinic-main.zip`
  （经典 Spring MVC demo，含 `@GetMapping`/`@PostMapping` 控制器，47 个 .java）。
  但它是**源码**，SootUp 要 .class → **你需要先把 petclinic 编译成 .class**。

## 1. 目标

JavaWorkerMain 从 Spring 控制器 .class 的注解提取路由，emit route→handler 边：

- 类级 `@RequestMapping("/owners")` + 方法级 `@GetMapping("/{id}")` 组合出完整
  path（类 path + 方法 path 拼接）。
- HTTP method 来自注解类型（GetMapping=GET / PostMapping=POST / ...；
  `@RequestMapping(method=RequestMethod.X)` 读 method 属性）。
- handler = 被注解的方法（对应 IR 里的 Method 节点）。
- 复用 Phase 1 的 IR 形态：emit `REFERENCES` 边（IrEnum 既有），带
  `route_method` / `route_path` / `cpg_inferred=spring.route` properties，source
  用所在 File（或 Class）节点，target 用 handler Method 节点。**proto 不动。**

## 2. 前置：拿到 petclinic .class（真实验证素材）

petclinic 是 Maven 项目。优先：
```
unzip spring-petclinic-main.zip → cd 进去 → mvn -o/-DskipTests package（或 compile）
→ target/classes/**.class
```
若 sandbox 无网下不到 Spring 依赖导致 mvn 失败：**不要硬造假数据**。退而求其次写
一个**最小但真实的 Spring 控制器 fixture**（几个 .java，真用 spring-web 的
`@RestController`/`@GetMapping`/`@PostMapping`/`@RequestMapping`），把 spring-web
jar 放 classpath 编译出 .class（jar 可从本地 maven cache `~/.m2` 找，或下载）。
关键是 **.class 里真的带 Spring 注解**，SootUp 真的读出来。把你最终用的素材来源和
命令如实写进 04-verification.md。

## 3. 实施

- 改 `JavaWorkerMain.java`：遍历类/方法时读 Spring 路由注解，拼 path + method，
  emit route REFERENCES 边（与 Phase 1 的 properties 命名一致：route_method/
  route_path/cpg_inferred）。注意 SootUp v2.0.0 读注解的 API（`getAnnotations()`
  返回 `AnnotationUsage`，注解类型用 `getAnnotation().getType()` 之类——**自己
  grep sootup jar 确认实际 API，别猜**）。
- 不动 Go shim / cpg-to-ir.sc（那是 Phase 1 Joern 系）/ 其它语言 / proto。

## 4. 验证（必须真实，禁止模拟）

- 用真实带 Spring 注解的 .class（petclinic 或最小真实 fixture）直接跑
  JavaWorkerMain（参考 task 202605270615 里 JavaWorkerMain 的本地跑法 + spike-java
  脚本），输出 IR proto。
- 用 Go proto.Unmarshal（参考 202605280225-v14-3-route-synthesizer/
  verify-fastapi-routes.go 的写法）dump route 边，确认：
  - 真实出现带 route_path/route_method 的 REFERENCES 边；
  - path 是类 path+方法 path 正确拼接（如 `/owners/{ownerId}/pets/{petId}/edit`）；
  - target 是真实 handler 方法，数量与 fixture 里的 `@*Mapping` 数对得上。
- 真实 route_path→handler dump 贴进 04-verification.md。

## 5. 关键约束

- **绝不 `docker compose up/down/recreate`**（固定 container_name + 相对 .data
  bind mount，从 worktree 跑会 wipe 主 DB，2026-05-28 出过事故）。本任务不需要
  docker（本地编译 + 跑 jar + Go verify 即可）。
- **commit 正文中文**（type(scope): 前缀英文，技术名词不硬翻译）。
- **不要 git commit**（Claude 来 cp 落 main + 重建 worker-java-soot 镜像 + 部署级
  验证）。
- 走完整 5 文档（01-05 + commands.md）落在本任务目录。
- TS Express/NestJS 是 Phase 3，本任务**只做 Java Spring**。

## 6. 参考

| 资料 | 路径 |
|---|---|
| Phase 1 实现（参照 IR 形态/dedup） | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` 的 FastApiRoute 部分 |
| Phase 1 verify 写法 | `agentic/tasks/202605280225-v14-3-route-synthesizer/verify-fastapi-routes.go` |
| Java worker | `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` |
| petclinic 源码 | `internal/bootstrap/assets/spring-petclinic-main.zip` |
| Java 本地跑脚本 | `scripts/spike-java-e2e.sh` |
| proto edge enum | `proto/ir/v1/analysis.proto` |
