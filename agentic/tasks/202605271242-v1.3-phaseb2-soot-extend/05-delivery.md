# 05 交付总结

## 文档信息

- Task ID: 202605271242-v1.3-phaseb2-soot-extend
- 需求标题: Phase B2 扩展 SootUp Java POC emit 边覆盖
- 日期: 2026-05-27
- 负责人: Codex

## 1. 变更说明

本次只修改 SootUp Java POC 的 emit 逻辑和任务文档，未修改 Go shim、ADR、proto 或 Maven 依赖。

代码变更集中在 `JavaWorkerMain.java`：

- 用 `SootMethod.getParameterTypes()`、`getReturnType()` 和 `SootField.getType()` 产出 `ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`。
- 为内部方法和外部 call target method signature 创建 `PARAMETER` / `RESULT` 节点与类型边。
- 递归遍历父类与接口超类型，按 `MethodSubSignature` 产出 `OVERRIDES`，不再依赖 `@Override` 注解。
- 遍历 Jimple `Stmt.getDef()` / `getUses()`，产出 `READS` / `WRITES` 到 field、local symbol、local access site 和 literal constant。
- 将 CFG 从旧折叠形态拆为 `CFG_NEXT` / `CFG_TRUE_BRANCH` / `CFG_FALSE_BRANCH`。
- 对 external interface 节点做类型升级，跳过 Java enum 的 `extends java.lang.Enum`，保证 ADR domain/range 校验通过。
- 统一边属性为 `provenance=static`、`analyzer=sootup`，保留 emit 端 strict-one 和 strong-edge self-loop 防护。

## 2. 验收结果

spring-core 6.2.0 JAR 实测：

- 节点：373,332，满足 >= 241K。
- 边：591,022，满足 >= 241K。
- edge type：14 类，满足 >= 12。
- 12 个硬目标边类型全部存在。
- ADR endpoint / batch 校验：0 errors。
- Maven package：通过。
- Go shim integration test：通过。

## 3. 未完成项与偏差

- `/tmp/spring-core-extracted/` 不存在，因此没有按目录 fixture 跑；使用同版本 spring-core 6.2.0 JAR 完成 bytecode fixture 验证。
- 未 git commit，符合用户要求“Claude 端 cp 落 main + commit”。
- `codex-output.log` 是既存未跟踪文件，本任务未处理。

## 4. 闭环结论

Phase B2 已闭环：SootUp Java POC 的实际 emit 覆盖从 W1 六类边扩展到 spring-core 实测 14 类边，硬目标边类型、节点/边规模和 ADR 合规校验均通过。所有改动保留在 working tree，未提交 commit。
