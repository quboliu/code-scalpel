# 方案设计

## 候选方案

### 方案 A：直接遍历 SootUp JavaView 与 method body

- 使用 SootUp bytecode frontend 载入目标 JAR。
- 从 class、field、method、StmtGraph、InvokeExpr 直接 emit POC 所需边。
- 优点：实现短，最贴 worker 原料验证目标；不依赖入口点或完整应用。
- 缺点：CALLS 是 body invoke 粒度，不是完整 CHA/RTA 可达 callgraph。

### 方案 B：以 SootUp callgraph 为主

- 使用 CHA/RTA 初始化 callgraph 后输出 CALLS。
- 优点：更接近未来 callgraph worker。
- 缺点：库 JAR 缺入口点时覆盖可能不足；API 需要 entry points，容易把 POC 变成 callgraph 配置问题。

## 最终方案

采用方案 A 为主，CLI 中保留轻量 callgraph 初始化尝试与错误收集，但验收统计以真实 class/body 遍历产物为准。这样可验证 SootUp 是否能载入 spring-core、解析 method body、构建 StmtGraph，并产出 Code Scalpel 需要的直接图谱原料。

## 输出模型

- Node：
  - `PACKAGE`：从 class package 推导。
  - `CLASS` / `INTERFACE` / `ENUM`：从 `JavaSootClass` kind 推导，record 仍输出为 `CLASS`。
  - `METHOD`、`FIELD`：从 class member 推导。
  - `BASIC_BLOCK`：POC 用 statement 级节点近似 basic block，id 带 method 与 statement index。
- Edge：
  - `CONTAINS`：package -> class、method -> CFG statement node。
  - `DEFINES`：class -> method/field。
  - `CALLS`：method -> invoked method signature。
  - `IMPLEMENTS`：class -> interface。
  - `EXTENDS`：class/interface -> superclass/superinterface。
  - `CFG`：statement node -> successor statement node。

## Java 21 fixture 判定

- lambda：class 可载入、synthetic `lambda$` method 可见且相关 method 有 CALLS/CFG，即 supported；只可载入但缺少 lambda body/call 为 partial；body 失败为 unsupported。
- record：record class 可载入，能观察到 `java.lang.Record` 继承及 record fields/accessors，即 supported；只载入 class 为 partial。
- sealed class：sealed interface 与 permitted implementation classes 可载入，implements 边存在则 partial；若 SootUp 暴露 permits metadata 再升级为 supported。本 POC 不伪造 permits attribute。
- virtual threads：class 可载入，能从 body 中 emit 到 `Thread.ofVirtual` 或 builder `start` 的 CALLS，即 supported；只能载入 class 为 partial。

## 验证方案

- `mvn package` 构建 fat jar。
- 下载 spring-core 6.2.0 JAR。
- 使用 `/usr/bin/time -v` 跑 spring-core，记录 elapsed 与 maximum resident set size。
- 使用 JDK 21 编译 fixture sources 成 JAR。
- 对 fixture JAR 跑 CLI，检查 JSON 中 Java 21 feature matrix 和边统计。

## 回滚方案

本任务只新增任务目录内文件。若 POC 不可用，可删除 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/` 并保留结果文档说明阻塞点；不影响主服务。
