# 01 需求 —— profile 切片3：单轮 → 分章节 agentic 生成（含重构）

> 父任务：`202606220232`（定靶子）切片3；遵循「研发期重构优先、不堆屎山」工作方式。

## 目标

把 profile 从**单轮 completion（一锅烩大 prompt）**改为**分章节聚焦生成 + 确定性装配**，提升**逻辑性/连贯性**（zread/codewiki 的多章节深度对标的核心）。每节只喂该节相关证据/源码，独立聚焦生成，再有序装配。

## 重构动因（非缝补）

当前 `ProfileHandler.Handle` 是 god-method：检查→加载→检索→单次大 completion→后处理→**切片1 mermaid 后置注入 bolt-on**→发布→大 meta。切片1（图）/切片2（源码）都是硬塞进单轮 prompt 的补丁。本切片**重构生成内核**：
- 抽出 `profileComposer`，Handle 变薄（只编排：加载依赖→Compose→发布）。
- 架构图（切片1）、检索源码（切片2）从「后置注入/大 prompt 混塞」升级为**按节路由的一等输入**（图进架构节、源码进深入剖析/关键流程节）。

## 方案要点

- 声明式 `sectionSpec`（key/title/instruction/证据切片/是否需源码/是否需图），覆盖画像既有 7 节结构（与前端大纲树契约一致）。
- 各节聚焦 prompt（共享精简头 + 本节证据 + 按需源码/图 + 指令）独立生成；**并发**生成（有界），确定性有序装配。
- 连贯性：每节头带全局 section 大纲 + 「勿与他节重复」约束。
- 韧性：单节失败 fail-open（跳过/占位），不毁整篇；保留切片1/2 的 fail-open。

## 非目标

- 不引入独立 planner LLM 调用（章节结构由 paradigm 既定，保持确定/简单；自适应大纲留作后续）。
- 不改前端、不改图谱、不动 A7/source-scoping backlog。

## 验收

- 单测：sectionSpec 证据路由 / 装配顺序 / 单节失败 fail-open。`go build/vet/test ./...`。
- live：dogfood profile 重生成后含全部章节、架构图在「架构总览」节内、源码在深入剖析/关键流程节、各节聚焦不重复、生成无错；功能不丢（大纲树仍可用）。
- 重构后 Handle 显著变薄，切片1/2 不再是 bolt-on 而是 composer 的结构化输入。
