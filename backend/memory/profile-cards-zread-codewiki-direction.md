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

**呈现面增强 A+B 已闭环**（`202606221050-profile-surface-enhancements`）：BE = A7+ 边 position 相对化根治 + GetKeyFlows 去星形（in-repo fanout + rankKeyFlows 真多层）+ BE1 UML 类图（GetTypeRelations IMPLEMENTS/EMBEDS，QN 身份消歧同名异包类型）+ BE3 多流程图带可点 file:line 调用点 + BE4 对外接口与边界（接口按实现者数，HTTP 路由不臆造诚实降级）+ 静态条件出节（sectionSpec.condition 替代 LLM planner，保 `## 标题` 契约）。FE = 三面板阅读器（左大纲/中正文/右 Q&A+图索引）+ 页内 Q&A 复用 useTaskStore + scroll-to-line（顺手修了 highlighted-line 全仓无 CSS 的真 bug）+ 架构图「Open in graph」深链。codex 双门（设计 rebuttal 砍 planner/真时序图/真多路由；review 无 P0/P1，3 P2 全修）。live 验证：profile 10 章节、5 图 mermaid 真渲染无报错、泄漏 0、三个同名 Analyzer 按 QN 区分。详见 [[a7-relativize-covers-nodes-and-edges]]。

相关：图谱质量已收口——Joern 四语言 Wave B（`202606202200-joern-crosslang-facts`）、Go 方法 qn 带包（`202606220410`）、**Go analyzer 质量三项（A7 文件路径相对化 + 架构图 main 标签消歧 + 跨包 source-scoping 排外部噪音，`202606220657`）已闭环**——A7 让 file:line 干净相对、source-scoping 一处净化 profile 架构图 + insights UI 外部伪包（reseed-free 查询层 file 过滤）。对标评测落 `06-benchmark-eval.md`（我方 3.95 综合略胜，呈现面待补：多页导航/UML 类图·时序图/嵌入 Q&A）。
**踩坑记**：仓库从 `WorkSpace/ResumeProj/` 移到 `WorkSpace/Aranya/ResumeProj/` 后，运行中的 docker 栈仍绑旧路径；一旦容器重建（如环境 /exit 恢复）会绑到旧空目录 → server Exit127（.api_key 挂载失败）+ DB 看似空。修复：从当前路径 `docker compose -p deployments down + up` 重启即恢复（数据在当前 .data，无丢失）。工作方式遵 [[refactor-over-patch-rnd-phase]]。
