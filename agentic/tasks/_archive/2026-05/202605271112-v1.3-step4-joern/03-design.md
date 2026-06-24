# 方案设计

## 候选方案

### 方案 A：在 Scala 脚本中引用 Java proto stub

优点是字段构造语义清晰；缺点是仓库没有 Java stub，生成并让 Joern script 加载会引入额外编译和 classpath 管理，违反本步骤“不做外部 Scala 编译”的约束。

### 方案 B：Joern script 输出 JSON，再由 Go/其他程序转 proto

优点是脚本简单；缺点是输出契约要求直接写 `AnalysisResult` proto bytes，也会把转换闭环拆成两个工具。

### 方案 C：Scala 脚本手写 proto3 二进制编码

优点是不依赖外部编译、不需要 Java stub，完全在 Joern shell 内完成；缺点是需要小心维护字段号和 wire type。`analysis.proto` 结构简单，字段以 string、int64、message、map 为主，手写编码风险可控。

## 最终方案

采用方案 C。

## 变更点

1. 新增 `cpg-to-ir.sc`
   - 使用 `importCpg(cpgPath)` 导入 CPG。
   - 通过 Joern/overflowdb 图 API 遍历节点与边。
   - 将 Joern 节点映射为 IR `Node`，保留 `FILE`、`NAMESPACE`、`NAMESPACE_BLOCK`、`TYPE_DECL`、`METHOD`、`MEMBER`、`METHOD_PARAMETER_IN`、`METHOD_RETURN`、`BLOCK`、`CONTROL_STRUCTURE`、`CALL`、`RETURN`、`LOCAL`、`IDENTIFIER`、`TYPE_REF`、`FIELD_IDENTIFIER`、`LITERAL`、`UNKNOWN` 等可承载 ADR 边端点的节点。
   - 将 Joern 边映射为 ADR-0004 `EdgeType`：
     - `AST` / `CONTAINS` / `SOURCE_FILE` → `CONTAINS` 或 `DECLARES`
     - `CALL` → `CALLS`
     - `IMPORTS` → `IMPORTS`
     - `BINDS` → `DEFINES`
     - `REF` → `REFERENCES`
     - `REACHING_DEF` → `READS`
     - `CFG` / `CONDITION` → `CFG_NEXT`
     - `TRUE_BODY` → `CFG_TRUE_BRANCH`
     - `FALSE_BODY` → `CFG_FALSE_BRANCH`
     - `EVAL_TYPE` → `FIELD_OF_TYPE` / `ACCEPTS` / `RETURNS`
   - 过滤 `DOMINATE`、`POST_DOMINATE`、`PARAMETER_LINK`、`CDG`、`ARGUMENT`、`RECEIVER`。
   - 对 `TYPE_DECL.inheritsFromTypeFullName` 推导 `EXTENDS` / `IMPLEMENTS`，仅当目标类型能在当前 IR 节点中找到时发边。
   - 写 `AnalysisResult` proto bytes 到 `outPath`。

2. 新增 `cpg-to-ir-test.sh`
   - 检查 Joern 是否安装，缺失时执行 `install.sh`。
   - 准备 tokio fixture。
   - 生成 tokio CPG。
   - 运行 `cpg-to-ir.sc`。
   - 用 Go 小程序反序列化 proto 并检查节点数、边数、边类型数量。

3. 新增 04/05/commands 文档

## 兼容性

- 不修改 proto schema。
- 不修改现有 benchmark CSV 输出。
- 转换器输出是标准 `AnalysisResult` proto bytes，可由现有 Go proto 类型读取。

## 回滚方案

本步骤只新增脚本和文档；如后续验证发现问题，删除新增的 `cpg-to-ir.sc` / `cpg-to-ir-test.sh` 或在 Step 5 暂不引用即可回滚。

## 验证方案

- 执行 `./cpg-to-ir-test.sh`。
- 额外执行 `protoc --decode=codescalpel.ir.v1.AnalysisResult proto/ir/v1/analysis.proto < /tmp/tokio-ir.bin | head -50`（如本机 `protoc` 可用）。
- 记录节点、边和边类型分布。

