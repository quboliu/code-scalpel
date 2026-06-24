# 03 方案设计

## 文档信息

- Task ID: 202605271242-v1.3-phaseb2-soot-extend
- 需求标题: Phase B2 扩展 SootUp Java POC emit 边覆盖
- 日期: 2026-05-27
- 负责人: Codex

## 1. 设计目标

- 在不改 schema 和 Go shim 的前提下，仅扩展 Java POC worker 的 emit 能力。
- 通过 SootUp v2.0.0 official API 产出签名类型边、字段类型边、override、数据流和 CFG canonical 边。
- 维持现有 POC 粒度：statement 级 `BASIC_BLOCK` 近似，不在本任务重构为真实 basic block 聚合。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 `JavaWorkerMain.java` 内扩展现有 GraphEmitter | 改动范围小，符合 POC 形态，验证路径最短 | 单文件继续变大 | 采用 |
| B | 新增多个 visitor / emitter 类并重组工程 | 结构更清晰 | 改动范围扩大，POC 工程无现成测试保护 | 暂不采用 |
| C | 在 Go shim 后处理补边 | 可复用 Go 工具链 | 违反 brief“不动 Go shim”，也不是 SootUp official API emit | 不采用 |

## 3. 最终方案

### 3.1 类型关系

- `emitMethodSignature` 使用 `JavaSootMethod.getParameterTypes()` 与 `getReturnType()`。
- 每个参数创建 `PARAMETER` 节点，method 通过 `DEFINES` 指向参数，参数通过 `ACCEPTS` 指向类型节点。
- 非 `void` 返回类型由 method 直接通过 `RETURNS` 指向类型节点。
- `emitFieldType` 使用 field signature type 产出 `FIELD_OF_TYPE`。
- 类型节点解析优先复用 view 内 class / interface / enum 节点；未知类型建 `NAMED_TYPE` 或 class-like external 节点，避免丢失引用。

### 3.2 OVERRIDES

- 对每个 method 遍历 owner 的所有 supertype：父类链、接口、接口父接口。
- 使用 `MethodSubSignature` 做 Java override 匹配。
- 找到父方法后建外部 method 节点（如尚未存在），产出 `OVERRIDES`。
- 不依赖 `@Override` 注解，注解仅可作为属性，不作为必要条件。

### 3.3 READS / WRITES

- 遍历每条 Jimple stmt 的 def/use。
- def 侧：field ref / static field ref 产 `WRITES` 到 `FIELD`；local 产 `WRITES` 到 `VARIABLE`。
- use 侧：field ref / static field ref 产 `READS` 到 `FIELD`；local 产 `READS` 到 `VARIABLE`。
- 变量节点 ID 用 method scoped local ID，避免跨方法重名冲突。
- field ref 优先解析为 `field:<signature>`；若该字段未在当前 view 里出现，创建 external `FIELD` 节点，符合 ADR target type。

### 3.4 CFG canonical 拆分

- `JIfStmt`：SootUp target list 的 true / false index 分别映射 `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH`。
- `JSwitchStmt`：successor 中 default 目标映射 `CFG_FALSE_BRANCH`，其他 case 目标映射 `CFG_TRUE_BRANCH`，可带 `case_value` 或 `branch` 属性；若 API 不暴露 case 值，则至少按 true/default 分类。
- 其他 successor 映射 `CFG_NEXT`。
- exceptional successor 用 `CFG_NEXT` 且标记 `exceptional=true`。

### 3.5 合规保护

- `SOURCE_STRICT_ONE` 覆盖 `ACCEPTS`、`FIELD_OF_TYPE`、`CFG_TRUE_BRANCH`、`CFG_FALSE_BRANCH`。
- strong-edge self-loop drop 覆盖 ADR 全局约束里的强归属边。
- 所有边 properties 带 `provenance=static`，另加 `analyzer=sootup` 表示来源。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `JavaWorkerMain.java` | 补 READS / WRITES、完整 OVERRIDES、CFG switch 分类、provenance 规范化 |
| 文档 | `agentic/tasks/.../01-05 + commands.md` | 记录需求、现状、设计、验证和交付 |
| 接口 | 无 | CLI 与 proto schema 不变 |
| 配置 | 无 | `pom.xml` 不变 |

## 5. 兼容性影响

- 向后兼容：新增节点 / 边，不删除现有主要结构边；JSON 输出 edge type 名称会更 canonical。
- 数据兼容：新增 `VARIABLE`、`PARAMETER` 和 external `FIELD` / type 节点，均为既有 proto NodeType。
- 部署兼容：仍用同一 fat jar 构建方式。

## 6. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| use/def API 不稳定 | 构建失败或漏边 | 用 Maven compile 迭代校准 | 编译错误、READS/WRITES 计数 |
| switch API 信息不足 | CFG_TRUE/FALSE 语义不完整 | 尽量用 target stmt / default target 可用 API；不足时记录限制 | CFG_* 分布 |
| 数据流 local 过多 | 节点/边大量增加 | 去重边，local scoped 在 method 内 | 节点数、边数、输出大小 |

## 7. 回滚方案

如新 worker 输出异常，可回滚本任务对 `JavaWorkerMain.java` 的改动，恢复 W1 POC fat jar；本任务未改 schema 和生产配置，回滚影响限于 POC worker 输出覆盖下降。

## 8. 验证方案

- 构建：`mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package`。
- 自测：用 `/tmp/spring-core-extracted/` 运行 fat jar 输出 `/tmp/spring-soot.bin`。
- 解码：编写临时 Go 程序读取 proto，统计节点数、边数、edge type set，并检查 12 个硬目标类型。
- 集成：`go test -tags integration ./pkg/analyzer/javasoot/...`。
- 合规：用 `pkg/graph/neo4j.ValidateEdgeWithEndpoints` 或等价逻辑检查 edge endpoint 类型。

## 9. 设计结论

方案可实施。边界限定在 POC Java worker 与任务文档，严格不改 ADR、proto、Go shim 和 git commit。
