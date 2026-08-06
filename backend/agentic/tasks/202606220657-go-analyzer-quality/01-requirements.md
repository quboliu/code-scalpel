# 01 需求 —— Go analyzer 图谱质量（A7 + source-scoping + insights 伪包）

> backlog 收口任务。延续「图谱即真相」「研发期重构优先」。

## 三个相关子项（同属 Go analyzer / 共享查询的图谱质量）

1. **A7 — 文件路径相对化（本任务首先做）**：Go analyzer 经 go/packages 拿绝对路径，沙箱
   `/tmp/job-<uuid>/source/<rel>` 泄漏进 `file` 属性，下游（files.Service 归档相对 key、
   profile file:line 深链）对不上；切片2/5 曾在 profile 层加 `normalizeSandboxSourcePath` 绕过。
   **根治**：analyzer 出 IR 后单点 `relativizeNodeFilePaths` 相对化到源根。
2. **Go source-scoping**：dep 包/外部 callee 以 shell 节点混入图（架构图里 runtime/golang.org 噪音）。
   已有 `opts.FilterStdlib` + `StdlibPrefixes` 部分基建。**待评估**：是否值得（外部包节点亦支撑
   library-dependency 分析，naive 删会破坏 → 倾向非破坏性 external 标记 + 下游过滤）。**先看对标
   评测（背景并行 agent）是否判定 dep 噪音伤门面，再定是否做 + 做多深。**
3. **insights UI 外部依赖伪包**：共享 `entityPackageExpr` 对无包实体回退 `(Receiver)`。in-project
   已由 go 方法 qn 带包（task 202606220410）修；外部 dep 残留。**待评估**：A7 + 方法 qn 后是否
   已基本消解；若否，随 source-scoping 一并处理。

## 验收

- A7：单测 + live reseed dogfood 后 `file` 属性为归档相对路径（`pkg/...`，无 `/tmp/job-`）；
  profile file:line 深链 path 正确；可移除 profile 层 normalizeSandboxSourcePath 工作绕过。
- source-scoping / insights：据评测结论决定范围；做则 live 坐实 + 不破坏 library 分析。
