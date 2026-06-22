# 01 需求 —— profile-card 呈现面增强（A+B）

> 父：profile-cards 主线（`202606220232`）。对标评测后补呈现面短板，把综合分从"略胜"拉向"碾压"。

## 目标
实现对标评测（`06-benchmark-eval.md`）指出的呈现面改进（A）+ 原 profile 增强（B），覆盖：
- **A1 图种类**：UML 类图 + 真/近似时序图 + 多流程图（含 B 多流程图），治调用链星形。
- **A2 页内 Q&A**：profile 页嵌 Agent QA loop，答案带 file:line。
- **A3 多页可导航**：8 章节 → 层级导航多面板（补 A2/C5 最大单项）。
- **A4 接口/数据模型节**：补对外 API + 数据模型两节。
- **A5 交互图**：架构图接图谱可视化画布，可点跳。
- **B 自适应大纲**：planner pass 动态章节。
- **B scroll-to-line**：文件查看器深链滚动到行（切片5 收尾）。

## 工作方式（用户硬要求）
- 分 **BE（后端生成）/ FE（前端）两流，能并行就并行**。
- **关键处做之前与 codex 讨论 + rebuttal**（`codex exec -s read-only` 对抗式设计评审，收敛后再动手）。
- **做完之后由 codex review + rebuttal**（`codex review` 审 diff，反驳/修后收口）。
- 延续：图谱即真相、确定性出图、研发期重构优先、症状级 live 验证、保前端 ## 标题契约。

## 验收
- 各子项：单测 + 全仓 build/test -race + live 症状级（profile 重生成看新图/节；puppeteer 看前端）。
- codex 双门（设计 rebuttal + review rebuttal）均收敛留痕。
- 综合呈现面（C/D5）实质提升，不退化既有（五切片/Go 质量）能力。
