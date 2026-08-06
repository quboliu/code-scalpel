# 01 需求分析

## 文档信息

- Task ID: 202605301001-workbench-doc-stage0-matrix
- 日期: 2026-05-30
- 任务类型: A 级规划与阶段控制
- 关联 Issue: https://github.com/quboliu/code-scalpel/issues/30

## 背景

用户明确要求不再选择“最小闭环”，而是按标准工程流程持续逐步推进 Issue #30 / Workbench Doc PRD，直到 PRD 中提到的能力全部闭环，并完成交付文档、验证与必要提交。

当前仓库已经有多轮 Workbench Doc / Doc Creation 实现任务，但缺少一个总控矩阵，将 PRD 的用户故事、实施决策、测试决策和当前代码证据逐项对齐。这会导致后续推进容易继续变成零散小 patch，无法证明最终 PRD 闭环。

## 目标

- 以 Issue #30 和 `agentic/tasks/202605300255-workbench-doc-prd/prd.md` 为 source of truth。
- 建立 Workbench Doc PRD 总能力矩阵。
- 明确每项能力当前状态：已闭环、已实现但未验证、部分实现、未实现、PRD 后置但总目标仍跟踪。
- 明确后续阶段顺序，使后续实现按标准阶段推进。
- 记录当前证据来源和风险，不把历史意图当作完成证明。

## 非目标

- 本阶段不改业务代码。
- 本阶段不补测试、不跑构建、不做浏览器冒烟。
- 本阶段不关闭 Issue #30。
- 本阶段不声明 Workbench Doc PRD 已完成。

## 影响范围

- 任务档案：`agentic/tasks/202605301001-workbench-doc-stage0-matrix/`
- 阶段矩阵：`agentic/tasks/202605301001-workbench-doc-stage0-matrix/prd-closure-matrix.md`

## 验收标准

- PRD 40 条用户故事全部进入矩阵。
- 关键实施决策和测试决策进入矩阵或阶段计划。
- 已完成、部分完成、未完成的判定有当前证据来源。
- 后续阶段顺序清晰，可直接进入 Stage 1。
