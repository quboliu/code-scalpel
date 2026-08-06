# 03 方案设计 — Java Spring 路由合成 Phase 2

## 文档信息

- Task ID: 202605280730-route-synth-phase2-java
- 日期: 2026-05-28
- 执行人: Codex

## 候选方案

| 方案 | 描述 | 优点 | 风险 | 结论 |
| --- | --- | --- | --- | --- |
| A | 直接在 Java worker 读 SootUp `AnnotationUsage`，输出 Class→Method `REFERENCES` route edge | 不改 proto；不引入新工具；符合 bytecode 输入模型 | 需要正确处理 annotation value 类型 | 采用 |
| B | 编译后用反射读取 annotation | Spring classpath 语义直观 | 需要加载用户 class，安全与依赖风险更高 | 不采用 |
| C | 等 Joern / 源码分析路径处理 Java Spring | 可拿源码位置 | 偏离当前 Java worker bytecode 路线 | 不采用 |

## 最终方案

在 `GraphEmitter.emitClass()` 中先提取类级 Spring path，然后每个 method emit 完成 method 节点后，读取方法级 route annotation 并输出 route edge。

edge 形态：

```text
Class --REFERENCES {cpg_inferred=spring.route, route_method=GET, route_path=/owners/{id}} --> Method
```

## 变更点

1. 增加 Spring annotation 常量与 helper：
   - `annotationName(AnnotationUsage)`
   - `annotationValues(...)`
   - `stringValues(...)`
   - `requestMethods(...)`
   - `joinRoutePaths(...)`
2. 方法级 mapping 识别：
   - `@GetMapping` → `GET`
   - `@PostMapping` → `POST`
   - `@PutMapping` → `PUT`
   - `@DeleteMapping` → `DELETE`
   - `@PatchMapping` → `PATCH`
   - `@RequestMapping(method=RequestMethod.X)` → 对应 method；若未声明 method，输出 `ANY`
3. path 读取规则：
   - 同时支持 `value` 与 `path`。
   - 类级无 path 时默认为空前缀。
   - 方法级无 path 时默认为 `/`。
   - 支持数组形式，多 path 产生多条 edge。
4. `addEdge()` 去重：
   - 对含 `route_path` 的 edge，把 `route_method` 与 `route_path` 纳入 key，避免同一 handler 多 route 被吞。
   - 其它 edge 保持现有行为。

## 兼容性

- proto 不变。
- 已有非 route edge 去重语义不变。
- 未使用 Spring mapping annotation 的 Java 项目输出不变。
- `@RequestMapping` 未声明 method 时使用 `ANY`，表示 Spring 默认匹配所有 HTTP method；下游仍可按 path 查询。

## 回滚方案

回滚 `JavaWorkerMain.java` 中 Spring route helper 与 route edge emit 相关改动即可；不涉及持久化 schema 或部署配置。

## 验证方案

1. 用 `javap` / jar grep 确认 SootUp 2.0.0 annotation API 与 value 类型。
2. 优先尝试解压并离线编译 `internal/bootstrap/assets/spring-petclinic-main.zip`。
3. 若 petclinic 离线编译失败，使用本地 Maven cache 的真实 `spring-web` / `spring-context` jar 编译最小 Spring controller fixture。
4. 执行 Maven package 编译 Java worker。
5. 用真实 `.class` 运行 `JavaWorkerMain --emit proto` 输出 IR。
6. 新增 Go verifier，用 `proto.Unmarshal` 读取 IR，筛选 `route_path` edge，校验：
   - edge type 是 `EDGE_TYPE_REFERENCES`
   - target 是 `NODE_TYPE_METHOD`
   - path 为类级 + 方法级正确拼接
   - route 数量与 fixture mapping 数量一致
7. 将真实 dump 写入 `04-verification.md`。
