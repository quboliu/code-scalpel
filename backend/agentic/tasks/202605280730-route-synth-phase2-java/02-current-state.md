# 02 现状分析 — Java Spring 路由合成 Phase 2

## 文档信息

- Task ID: 202605280730-route-synth-phase2-java
- 日期: 2026-05-28
- 执行人: Codex

## 当前实现位置

- Java worker 位于 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java`。
- worker 通过 SootUp `JavaView` 遍历 class、field、method、method body，并输出 `AnalysisResult` proto。
- 当前 IR 已有 `NODE_TYPE_METHOD`、`EDGE_TYPE_REFERENCES`、edge properties，不需要改 proto。
- 当前 worker 没有显式 `NODE_TYPE_FILE` 节点；class、method 等节点通过 `Location.file_path` 记录推导出的 `.class` / `.java` 路径。

## SootUp 注解 API 观察

已用本地 Maven cache 中 SootUp 2.0.0 jar 确认：

- `JavaSootClass.getAnnotations()` 与 `JavaSootMethod.getAnnotations()` 返回 `Iterable<AnnotationUsage>`。
- `AnnotationUsage.getAnnotation()` 返回 `sootup.core.types.ClassType`，可用 `getFullyQualifiedName()` 取注解类型名。
- `AnnotationUsage.getValues()` 返回 `Map<String,Object>`。
- `AsmUtil.createAnnotationUsage(...)` 会把 ASM annotation values 转成 Java 对象：
  - 普通字符串仍是常量对象或字符串可经 `toString()` 读取。
  - 数组值转成 `List`。
  - enum 值转成 `sootup.core.jimple.common.constant.EnumConstant`，可用 `getValue()` 取 `GET` / `POST` 等值。

## Phase 1 IR 形态

Phase 1 FastAPI 在 `cpg-to-ir.sc` 中对 route decorator 输出：

```text
File --REFERENCES {cpg_inferred=fastapi.route, route_method=GET, route_path=/items/{item_id}} --> handler
```

本任务复用 properties 名称，但 Java worker 现状没有 File 节点，因此 source 采用 Class 节点，符合 brief 允许的 “File（或 Class）节点”。

## 关键调用链

1. `main` 解析 `--source` 与 `--emit`。
2. `GraphEmitter.analyze()` 创建 SootUp input location 与 `JavaView`。
3. `emitClass()` 生成 package、class、field、method 相关节点与边。
4. `emitMethod()` 生成 method 节点、签名、override、body、call、data flow、CFG。
5. `addEdge()` 当前按 `type + source + target` 去重，不区分 properties。

## 已知问题

- 没有 Spring route 注解识别。
- `addEdge()` 对 `REFERENCES` 的去重 key 不含 properties；同一个 class/method 的多个 route 会被去重吞掉。
- path 拼接、`value` / `path` alias、`@RequestMapping(method=...)` enum 读取尚未实现。

## 上下游影响

- 上游：只要求输入 `.class` 中真实保留 Spring runtime annotations。
- 下游：图谱消费端可继续用 `route_path` / `route_method` 查询 route，不需要 proto 或 schema 变更。
- 部署：本任务不重建镜像；部署级验证由后续主仓库流程执行。
