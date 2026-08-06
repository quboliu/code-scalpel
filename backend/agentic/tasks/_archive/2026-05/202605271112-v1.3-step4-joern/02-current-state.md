# 现状分析

## 当前实现位置

- Joern benchmark 任务目录：`agentic/tasks/202605270615-w1-joern-benchmark/`
- Joern 安装脚本：`agentic/tasks/202605270615-w1-joern-benchmark/install.sh`
- benchmark 脚本：`agentic/tasks/202605270615-w1-joern-benchmark/bench.sh`
- IR proto 定义：`proto/ir/v1/analysis.proto`
- CPG 到 ADR 映射说明：`agentic/tasks/202605270615-w1-joern-benchmark/02-cpg-to-adr-mapping.md`

## 关键路径

当前 benchmark 路径是：

1. `install.sh` 下载 JDK 21 与 Joern CLI。
2. `bench.sh` 准备 fixture，调用 `rust2cpg` / `javasrc2cpg` / `c2cpg.sh` 生成 CPG。
3. `bench.sh` 调用 `joern-export` 导出 Neo4j CSV，并统计 CPG node / edge 类型。

本步骤需要替换第 3 步的导出方式：用 `joern --script cpg-to-ir.sc` 直接读取 CPG 并写 IR proto。

## 已知数据

tokio fixture 的 Joern CPG 统计显示：

- 节点类型包括 `METHOD`、`CALL`、`IDENTIFIER`、`TYPE_DECL`、`LOCAL`、`BLOCK`、`RETURN`、`CONTROL_STRUCTURE`、`METHOD_RETURN`、`MEMBER`、`NAMESPACE_BLOCK`、`FILE`、`METHOD_PARAMETER_IN` 等。
- 边类型包括 `AST`、`ARGUMENT`、`RECEIVER`、`REF`、`REACHING_DEF`、`CONDITION`、`TRUE_BODY`、`FALSE_BODY`。
- rust2cpg 的 CFG 不是普通 `CFG` 边，而是 `CONDITION` / `TRUE_BODY` / `FALSE_BODY` 子类型。

## 影响上下游

- 上游：Joern frontend 仍负责生成 CPG。
- 本步骤：转换器只读 CPG，不修改 CPG。
- 下游：Step 5 的 worker-joern 可直接复用本脚本，并从 `outPath` 读取 proto bytes。

## 现有缺口

- 仓库内尚无 `cpg-to-ir.sc`。
- Step 4 任务目录尚无 04/05/commands 文档。
- 当前仓库只有 Go 生成的 proto stub；Joern script 内没有可直接引用的 Java IR stub，因此需要避免引入外部编译依赖。

