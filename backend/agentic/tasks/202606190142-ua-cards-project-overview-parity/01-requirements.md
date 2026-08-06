# 01 需求分析 —— UA Cards ProjectOverview 文件类别对齐

## 背景

Cards 视图正在逐步对齐 Understand Anything（UA）原生 dashboard。用户要求本次 worker 独立创建父目录 worktree，在阅读 UA 原生 `ProjectOverview` 后，只选择一个 Project Overview 薄切片实施，且改动范围限制在 `ProjectOverviewPanel`、locales 与相关测试内，避免触碰 `GraphView` / `Sidebar`。

## 目标

- 对齐 Cards `ProjectOverviewPanel` 与 UA 原生 `ProjectOverview` 的一个局部行为。
- 本次选择的薄切片：文件类别 breakdown 的排序与显示语义。
- UA 原生文件类别按固定语义顺序展示：code、config、docs、infra、data、domain。
- UA 原生仅在存在非代码类别时展示文件类别 breakdown，避免纯代码项目出现只有一行“代码”的低信息区块。
- 添加相关前端测试，锁定排序与纯代码隐藏行为。

## 非目标

- 不接入新的后端项目元数据。
- 不新增 `analyzedAt`、frameworks 等需要上游数据支持的字段。
- 不修改 `GraphView`、`CardsSidebar` 或图谱状态流。
- 不重构 Cards model、diff overlay、theme engine 或布局架构。

## 用户故事

作为 Cards 视图用户，当项目包含配置、文档、基础设施或数据文件时，我希望 Project Overview 的文件类别以 UA 原生一致的稳定顺序呈现，方便跨项目扫描；当项目只有代码文件时，该区块不应占用侧栏空间。

## 输入输出

- 输入：`CardsGraphModel.files` 内的文件路径、文件名与现有类别推导函数。
- 输出：Project Overview 中的文件类别 breakdown。

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx`
- `web/app/src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx`
- 本任务文档与命令记录。

## 约束

- 只能基于现有 Cards 模型推导，不编造 UA `project` 元数据。
- 文档使用新加坡中文。
- 提交必须在独立 worktree 的 `feat/ua-cards-project-overview-parity` 分支上完成，不 push，不 merge。

## 风险

- 纯代码项目隐藏文件类别区块后，若用户期待看到“代码 N”会少一个统计入口；但总文件数与节点统计仍在顶部 metric 中保留。
- 文件类别仍由前端路径规则推导，不代表后端 ground truth。

## 验收

- 文件类别 rows 使用固定 UA 顺序，而非按数量排序。
- 只有存在非代码类别时才渲染 `文件类别 / File Types` 区块。
- 相关 Vitest 覆盖通过。
- 必要 lint / typecheck 执行并记录结果。
