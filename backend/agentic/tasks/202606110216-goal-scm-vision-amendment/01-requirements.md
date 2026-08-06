# 需求分析（简化，S 级文档改动）

## 背景

用户对基石文档补充一项产品决策：CodeScalpel 的终极愿景是自建 GitHub 级代码托管平台能力，现阶段仅复用 GitHub；v2 当前开发支持「从指定 GitHub 仓库拉取代码 + 推送产出到指定仓库，源与目标可为不同仓库」。GOAL.md 与 v2 概要设计均须体现。

## 目标

1. GOAL.md「四、平台基座」新增「代码托管：现阶段复用 GitHub，终极愿景自建」条款（原「范式约束与 Agent 创造性」顺延为第 6 节）。
2. `docs/design/v2-overall-design.md` 同步：新增决策 D13（Git 桥接，`pkg/scm` + ScmProvider 接口留替换位）、C4 图加 GitHub 节点、模块地图加 `pkg/scm`、里程碑插入 M1「Git 双通道」（后续顺延为 M0–M8）、追溯矩阵补行。

## 验收

- 两份文档修订一致、无遗漏交叉引用（M 编号、基座节号）
- 改动的 mermaid 图经真实渲染器验证
- commit + push
