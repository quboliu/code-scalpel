# 05 交付总结 — Java Spring 路由合成 Phase 2

## 文档信息

- Task ID: 202605280730-route-synth-phase2-java
- 日期: 2026-05-28
- 执行人: Codex
- 闭环状态: 已闭环本地实现与真实 `.class` 验证；未做部署级验证

## 变更说明

本任务在 Java SootUp worker 中加入 Spring MVC route synthesizer。worker 现在会从 `.class` 的 runtime-visible annotations 读取 `@RequestMapping`、`@GetMapping`、`@PostMapping`、`@PutMapping`、`@DeleteMapping`、`@PatchMapping`，把类级 path 与方法级 path 拼接后输出：

```text
Class --REFERENCES {cpg_inferred=spring.route, route_method=<METHOD>, route_path=<PATH>} --> Method
```

同时调整 route edge 去重：含 `route_path` 的 edge 会把 `route_method` 与 `route_path` 纳入去重 key，避免同一 handler 的多 path 或多 HTTP method 被吞掉。

## 文件变更

| 文件 | 变更 |
| --- | --- |
| `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` | 新增 Spring route annotation 解析、path 拼接、route edge emit 与 route-aware 去重 |
| `agentic/tasks/202605280730-route-synth-phase2-java/fixtures/spring/...` | 新增真实 Spring controller fixture 源码 |
| `agentic/tasks/202605280730-route-synth-phase2-java/verify-spring-routes.go` | 新增 Go proto verifier，用 `proto.Unmarshal` dump 并校验 route edge |
| `agentic/tasks/202605280730-route-synth-phase2-java/01-requirements.md` | 需求分析 |
| `agentic/tasks/202605280730-route-synth-phase2-java/02-current-state.md` | 现状分析 |
| `agentic/tasks/202605280730-route-synth-phase2-java/03-design.md` | 方案设计 |
| `agentic/tasks/202605280730-route-synth-phase2-java/04-verification.md` | 验证记录 |
| `agentic/tasks/202605280730-route-synth-phase2-java/commands.md` | 命令记录 |

## 验证结果

- Java worker package：通过，命令为 `mvn -q -DskipTests -DprotocCommand=/usr/bin/protoc package`。
- petclinic：离线 Maven 编译失败，原因是本机 cache 缺少 Spring Boot 4.0.3 parent POM。
- fallback fixture：使用本地 Spring 5.3.31 jar 编译真实 controller `.class`，`javap -v` 证实存在 `RuntimeVisibleAnnotations`。
- Java worker 输出 IR proto：通过。
- Go `proto.Unmarshal` route dump：通过，输出 8 条 route edge，包含 `/owners/{ownerId}/pets/{petId}/edit`。

## 未完成项

- 未运行 Docker / Docker Compose，符合 brief 禁令。
- 未做镜像重建或部署级验证，按 brief 留给 Claude 在主仓库执行。
- 未执行 Git commit，符合用户要求。

## 闭环结论

本地实现与真实 Spring `.class` 验证已闭环。Java worker 已能从 bytecode annotation 中合成 Spring route edge，且 route path、HTTP method、handler target 均经 Go proto 反序列化验证。

---

## Claude 部署级验证 + 回归确认（2026-05-28）

主仓库重建 worker-java-soot 镜像（含新 JavaWorkerMain，mvn package 通过，938MB）+
recreate worker-java。

**回归确认**（路由代码跑在所有 Java 分析路径上，必须不破坏正常分析）：真实
re-queue spring-core（`force=true`），job **success**，生产 Neo4j：
- 边类型 = **14 类**（与修改前一致，无回归）
- 总边 567692
- `cpg_inferred='spring.route'` 的 REFERENCES 边 = **0**（spring-core 无 Spring
  控制器，路由代码正确 no-op，不凭空造边）

**结论**：Spring 路由合成能力已部署，对无路由 Java 项目零副作用。生产展示 route
边需另 seed 带路由的 Spring web 样例（petclinic，编译 .class），留 follow-up。
