---
name: profile-cards-zread-codewiki-direction
description: 主线方向——profile-cards 对标并超越 zread.ai/Google codewiki，用图谱+检索+渲染三武器
metadata:
  type: project
---

当前产品主线：把每个项目的 **profile-card（项目门面）** 做到对标并**超越** zread.ai 与 Google Code Wiki（同范式 AI code wiki）。超越维度：**逻辑性 / 丰富程度 / 可读性 / 理解性**。

**我方独有三武器**（标杆靠 LLM 读代码推断结构、会幻觉；我们有确定性真相）：
1. 知识图谱（确定性结构 → 出图不幻觉）
2. 代码文本检索（hybrid：向量+全文+图邻居 → 读真实源码）
3. 内置渲染（mermaid/d2/plantuml/graphviz）

定靶子 + 切片路线在 `agentic/tasks/202606220232-profile-cards-zread-codewiki-benchmark/`。
**五切片全部完成**：切片1 图谱确定性架构图（`202606220244`）✅、切片2 代码检索读真实源码+file:line（`202606220439`）✅、切片3 单轮→分章节 agentic 生成（重构生成内核，`202606220519`）✅、切片4 关键流程调用链图（`202606220547`）✅、切片5 file:line 前端深链导航（`202606220616`）✅。门面已是「分章、图文并茂（架构图+流程图）、引用真实代码且可点击跳转」对标超越形态。后续可选：自适应大纲（planner pass）/多流程图/zread-codewiki 同项目逐维对比。

相关：图谱质量前置已收口——Joern 四语言 Wave B（`202606202200-joern-crosslang-facts`）、Go 方法 qn 带包（`202606220410`）。遗留 backlog：Go source-scoping + A7 沙箱路径相对化（Go analyzer 质量任务）、insights UI 外部依赖伪包。工作方式遵 [[refactor-over-patch-rnd-phase]]。
