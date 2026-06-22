# 01 需求 —— profile 切片2：接代码检索（写作前读真实源码）

> 父任务（定靶子）：`202606220232-profile-cards-zread-codewiki-benchmark`，切片2。

## 目标

让 profile 生成**写作前先检索代表性源码进上下文**，写作时引用 `file:line` 深链。这是和 zread/codewiki 拉开**理解性 / 丰富度**差距的核心——当前 profile 写作**只看图谱聚合统计、没读过一行真实源码**。

## 现状（已查实）

- `ProfileHandler.Handle` 单轮 completion，prompt 只喂 `LoadProjectEvidence`（图谱聚合：包/热点/耦合/复杂度），无源码。
- 武器 B 已就绪但未接：`rag.HybridRetriever`（向量+全文+图邻居 RRF）+ `rag.ContextAssembler`（`enrichWithSourceCode` 经 `files.Service.GetContentByProjectID` 取真实源码片段、Method 自动带父结构体、产 `file:line` + ```代码块）。
- 生成 worker `buildArtifactHandlers` 已具全部依赖：`neo4jClient`、`embeddingProvider`、`s3`→`filesapi.NewService`。

## 方案要点

ProfileHandler 新增可选 `CodeContextProvider`：以图谱证据派生的 seed 查询（top 热点函数/包名 + 项目名）跑 HybridRetriever → ContextAssembler 装配真实源码 → 注入 prompt「代表性源码」节，并指示 LLM 据此写作 + 引用 file:line。embedding 不可用时降级为全文+图邻居（仍读到源码）。

## 非目标

- 不改单轮→分章 agentic（切片3）、不做流程时序图（切片4）、不改前端导航（切片5）。
- 不做 Go source-scoping（独立 backlog）。
- 不新写检索/取源码逻辑——复用既有 HybridRetriever + ContextAssembler。

## 验收

- 单测：seed 查询派生 + 注入逻辑。`go build ./...` + 相关包测试。
- live：dogfood profile 重生成后正文出现**真实源码片段 + file:line 深链**（深入剖析/热点章节据真实代码而非仅统计）；console/生成无错。
