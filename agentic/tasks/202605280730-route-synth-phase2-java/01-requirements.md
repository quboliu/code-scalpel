# 01 需求分析 — Java Spring 路由合成 Phase 2

## 文档信息

- Task ID: 202605280730-route-synth-phase2-java
- 日期: 2026-05-28
- 执行人: Codex
- 任务级别: A

## 背景

Phase 1 已在 Joern Python FastAPI 路径中把 framework route 合成为 IR `REFERENCES` edge，并通过 `route_method`、`route_path`、`cpg_inferred` properties 暴露给图谱消费端。本任务把同一 IR 形态扩展到 Java Spring MVC，但 Java worker 的输入是 bytecode `.class`，必须从 Spring runtime-visible annotation 中读取路由信息。

## 目标

1. 在 `JavaWorkerMain.java` 中识别 Spring MVC 控制器与路由注解：
   - 类级 `@RequestMapping`
   - 方法级 `@RequestMapping`、`@GetMapping`、`@PostMapping`、`@PutMapping`、`@DeleteMapping`、`@PatchMapping`
2. 正确拼接类级 path 与方法级 path，例如 `/owners/{ownerId}/pets` + `/{petId}/edit`。
3. 输出 `REFERENCES` edge：
   - source 使用现有 Java IR 中可用的 Class 节点
   - target 使用 handler Method 节点
   - properties 包含 `cpg_inferred=spring.route`、`route_method`、`route_path`
4. 不修改 proto、Go shim、Joern `cpg-to-ir.sc`、TS/Express/NestJS 相关逻辑。
5. 使用真实带 Spring 注解的 `.class` 做验证，并用 Go `proto.Unmarshal` dump route edge。

## 非目标

- 不处理 TypeScript / Express / NestJS route。
- 不新增 IR enum 或 proto 字段。
- 不运行 Docker / Docker Compose。
- 不做镜像重建、线上部署或部署级验证。
- 不提交 Git commit。

## 输入输出

- 输入：Java bytecode root、jar、war 或已编译 Maven/Gradle class 输出目录。
- 输出：Java worker 既有 IR proto/json；Spring route 以 `REFERENCES` edge properties 形式表达。

## 影响范围

- 主要修改：`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java`
- 验证辅助：本任务目录下可新增 Go verifier 和真实 Spring fixture。
- 不涉及数据库、公共 API、鉴权、支付、生产配置或部署脚本。

## 约束

- 必须先确认 SootUp 2.0.0 注解读取 API，不能猜测。
- 验证素材必须是真实 Spring 注解编译出的 `.class`，不能手造 IR。
- 验证必须通过 Go `proto.Unmarshal` 读取真实 worker 输出。
- 文档与命令记录使用新加坡中文。

## 风险

- SootUp annotation values 类型不直观，尤其 `@RequestMapping(method=...)` 可能是 `EnumConstant` 或 `List<EnumConstant>`。
- Spring mapping 注解支持 `value` 与 `path` 两个别名；若只读一个会漏 route。
- 同一 handler 多 path 或多 HTTP method 时，edge 去重若只按 source/target/type 会吞掉不同 route。
- Spring 未显式 method 的 `@RequestMapping` 语义是匹配多种方法；需要输出可查询的合理 method 表达。

## 验收标准

1. Java worker 编译通过。
2. SootUp API 观察结果写入验证文档。
3. 真实 Spring `.class` 能输出 route edge。
4. Go verifier dump 中能看到类级和方法级 path 正确拼接，target 指向真实 handler method。
5. `04-verification.md` 贴出真实 `route_method route_path -> handler` dump。
6. 未运行 Docker，未执行 Git commit。
