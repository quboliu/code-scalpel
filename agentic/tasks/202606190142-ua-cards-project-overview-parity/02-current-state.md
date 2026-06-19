# 02 现状分析 —— ProjectOverview 文件类别差异

## UA 原生实现

实际参考源码位于：

`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/reference/项目参考/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/ProjectOverview.tsx`

用户给出的 `agentic/references/understand-anything/...` 在当前 worktree 中不存在，`agentic/references` 只有占位 README 和 `.gitignore`；仓库研究文档确认真实参考副本在 `reference/项目参考/Understand-Anything/`。

UA 原生 `ProjectOverview` 的文件类别逻辑：

- 先构造固定数组 `categoryBreakdown`，顺序为 code、config、docs、infra、data、domain。
- 计算 `hasNonCodeNodes`，只有非 code 类别数量大于 0 时才显示文件类别 breakdown。
- 渲染时只过滤 `count > 0`，不重新按数量排序。

这会让区块在多项目之间具有稳定顺序，也避免纯代码图谱出现低信息的单行类别。

## Cards 当前实现

本地文件：

`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx`

当前实现已经具备此前切片补上的 UA 洞察：

- 文件类别 rows；
- 语言 chips；
- 节点类型分布；
- 复杂度分布；
- 连接最多节点；
- 平均连接数。

但 `buildFileCategoryRows` 当前行为与 UA 原生仍不同：

- rows 由 `Object.keys(counts)` 生成后，先过滤 `count > 0`，再按 `count desc` 与 label 排序。
- 只要有任意文件，就会显示文件类别区块；纯代码项目会显示单行“代码”。

## 相关测试

现有 `ua-cards-diff-summary-panel.test.tsx` 已渲染 `ProjectOverviewPanel` 并断言：

- diff summary 显示 / 隐藏；
- 概览色值使用 UA theme variables；
- 文件类别 code dot 存在。

由于当前 fixture 只有 `.go` 文件，新增 UA 语义后该 code dot 不应在纯代码 fixture 中出现，需要调整测试 fixture 或新增独立用例。

## 可行薄切片

候选包括 analyzedAt/project metadata、文件类别排序/文案、most connected 展示细节、stats cards 细节。当前 model 没有可靠 `project.name`、`description`、`frameworks`、`analyzedAt` 字段；如果在本切片硬加展示会产生伪数据或需要改上游。文件类别排序/显示只依赖现有组件内部推导，最符合本次改动边界。
