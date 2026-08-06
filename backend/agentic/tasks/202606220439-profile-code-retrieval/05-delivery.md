# 05 交付总结与闭环

> task：202606220439-profile-code-retrieval（profile 切片2）。状态：**已闭环**（live 坐实读真实源码 + file:line）。

## 一、变更

- `pkg/artifact/types.go`：`CodeContextProvider` 接口。
- `pkg/artifact/handlers.go`：`ProfileHandler.WithCodeContext` + `retrieveSourceContext`（fail-open）+ `buildSeedQueries`（图谱热点派生 seed）+ `buildProfilePrompt` 注入「代表性源码」节 + file:line 引用约束 + `meta.code_context`。
- `cmd/worker/main.go`：`ragCodeContextProvider` 适配器（多查询 Retrieve→去重截断→Assemble）+ `normalizeSandboxSourcePath`（还原 A7 沙箱绝对路径）+ ProfileHandler 接线（neo4j+s3 齐备才接）。
- 单测 `codecontext_test.go`。

## 二、效果

profile 写作从「只看图谱聚合统计」→ **写作前检索代表性真实源码进上下文**，正文嵌真实代码块 + `file:line` 深链（干净相对路径）。这是相对 zread/codewiki 的**理解性/丰富度**核心能力。复用既有 RAG（HybridRetriever + ContextAssembler），未重写检索/取源码。

## 三、闭环验收

- 单元 + 全仓 build/vet/test 通过。
- live：dogfood profile 重生成（run 306f9bd7）→ code_context meta `retrieved:true, seed_query_count:6, chars:5594`；产物 4 个 ```go 真实代码块、7 处干净 file:line、0 个 /tmp 泄漏路径；热点函数 Analyze 检索回真实实现。

## 四、遗留 / 后续

1. **A7 根治（另立项）**：本切片用 `normalizeSandboxSourcePath` 绕过 Go 沙箱绝对路径泄漏；根治应在 Go analyzer 相对化 file 属性 + reseed（与「Go source-scoping」可合并为一个 Go analyzer 质量任务）。
2. **embedding provider**：当前若 EMBEDDING_API_KEY 空则向量腿降级，靠全文+图邻居（seed 为符号名，命中良好）；配齐 embedding 可提升语义召回。
3. **下一切片**：切片3（单轮→分章节 agentic 生成，逻辑性）/ 切片4（流程时序图）/ 切片5（前端深链导航）。

## 五、对主线

profile 三大能力已接通其二：**图谱出图（切片1）+ 读真实源码（切片2）**。逻辑性骨架（切片3 分章 agentic）是下一个最大杠杆。
