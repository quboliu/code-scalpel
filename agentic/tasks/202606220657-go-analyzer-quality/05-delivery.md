# 05 交付总结与闭环

> task：202606220657-go-analyzer-quality。状态：**A7 + dup-main 已闭环**；source-scoping/insights 已定范围待决策。

## 已完成（live 坐实）
1. **A7 文件路径相对化（根治）**：`pkg/analyzer/golang` 出 IR 后 `relativizeNodeFilePaths` 把绝对沙箱路径相对化到源根。所有消费者受益（files.Service、profile file:line 深链）。删除切片2 profile 层绕过。reseed dogfood 后 0 泄漏。
2. **架构图 main 标签消歧**：对标评测 gap#2 之一。渲染层 nodeLabel 用目录短名，无需 reseed。

## 已完成（续）—— source-scoping
跨包调用 file 过滤一处净化 profile 架构图 + insights UI 外部伪包（共享查询），reseed-free，不动 library 分析。live 坐实架构图外部噪音=0。

## 原待办（现已完成）
**source-scoping / 外部依赖 de-noise**（同时解 insights UI 外部伪包）：
- 现象：架构图含 runtime/golang.org dep 噪音边（评测 gap#2）；insights 跨包面板 + profile CrossPackageCalls 仍有 ~6.7% 外部 `(Receiver)` 伪包。
- 根因：dep 包/外部 callee 以 shell 节点入图（IMPORTS / callgraph callee）。
- **建议方案（非破坏性）**：analyzer 给非 root（dep）包/实体打 `external` 标记（不删——外部包节点支撑 library-dependency 分析），下游（GetPackageGraph / LoadProjectEvidence / 架构图 + entityPackageExpr）按标记过滤项目内。已有 `opts.FilterStdlib`+`StdlibPrefixes` 部分基建可复用。
- 成本：1 次 analyzer 改 + reseed（~13min/项目）+ 下游过滤。需逐语言验证不破坏 library 分析。
- 替代（更轻）：profile 证据层按「包有无 symbol 计数」过滤 dep shell（reseed-free），但只清 profile 不清 insights UI。

## 对主线
profile 门面 file:line 现为干净相对路径（A7）、架构图标签去重（dup-main）。剩余 dep-noise 是图谱质量收尾项。
