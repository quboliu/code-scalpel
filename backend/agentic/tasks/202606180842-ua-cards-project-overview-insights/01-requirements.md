# Cards Project Overview 洞察对标需求

## 背景

Cards 视图目标是逐步完整接入 Understand Anything 的原生 UI 与交互。当前 Project Overview 面板已经具备基础统计、导览、节点类型分布、层级分布和连接最多节点，但相比 UA 原生 `ProjectOverview.tsx`，仍缺少若干项目洞察区块。

## 目标

- 对齐 UA Project Overview 中可由现有 Cards 图谱真实推导的展示能力。
- 增加语言 / 文件类型概览、复杂度分布等信息，提升项目第一屏认知密度。
- 保持中英文国际化，默认中文文案完整。
- 不伪造后端暂无字段，例如 `project.analyzedAt`、`project.frameworks` 等。

## 非目标

- 不引入新的后端接口或数据库字段。
- 不重写 React Flow 画布布局。
- 不改变 Cards 视图的 drill-in、导览、历史路径和筛选行为。

## 用户故事

- 作为用户，我进入 Cards 项目概览时，可以像 UA 一样快速看到项目规模、主要语言 / 文件类型、复杂度分布和高连接节点。
- 作为用户，我希望这些信息来自当前知识图谱真实数据，而不是为了对标视觉效果而硬编码。

## 输入输出

- 输入：`CardsGraphModel` 中的 packages、files、symbols、relations、neighborsByNode、nodeToSelection。
- 输出：Project Overview 面板新增真实推导的洞察区块。

## 影响范围

- `CardsProjectOverviewPanel.tsx`
- `cardsVisibleGraph.ts`
- `locales.ts`
- `cards.module.css`

## 风险

- 复杂度分布若与筛选器算法不一致，会造成用户理解偏差。
- 语言 / 文件类型推导不能过度猜测，避免错误展示。
- 面板内容增加后，侧栏滚动和视觉密度需要保持可用。

## 验收标准

- Project Overview 展示复杂度分布。
- Project Overview 展示从文件扩展名推导的语言 / 文件类型 chips。
- 复杂度分布复用 Cards 现有复杂度判断逻辑。
- 中英文文案完整。
- 前端构建通过，3000 部署后浏览器验证无 console error。
