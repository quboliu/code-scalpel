# 01 需求分析

## 背景

用户要求 Cards 视图持续对标 Understand Anything 的全量 UI 与交互能力，并明确要求从架构层面干净接入，不能继续在单文件中堆功能。上一轮已经补齐 LayerLegend；下一步应推进 UA parity matrix 中的 `CardsDashboardShell` 与 UI 状态入口。

## 目标

- 建立 Cards Dashboard Shell 模块，固化 UA 风格工作台结构：header、search、warning、graph/sidebar 主区、dock/modal/overlay、command palette。
- 建立 Cards Dashboard Chrome hook，集中管理全局 chrome 状态：theme、help、command palette、export menu 以及对应 open/close 动作。
- 保持 `/codesets/[id]/graph?view=cards` 的用户可见行为不变。
- 为后续 Theme、Keyboard、Export、Diff、Mobile 等 UA 能力提供稳定 seam。

## 非目标

- 不引入第二套 graph 数据事实源。
- 不改变 RelationshipPath、Package Island、Road Network 或 View Projection 语义。
- 不在本切片引入 Zustand；当前先收敛 UI chrome 状态，后续若有多 adapter 需求再升级状态真源。
- 不改变现有视觉皮肤和交互入口。

## 用户故事

1. 作为用户，我希望 Cards 页面功能保持稳定，架构重构后不会影响搜索、筛选、路径、代码查看和视图切换。
2. 作为开发者，我希望页面外壳有一个稳定模块，后续做移动端、主题、导出、快捷键时不必继续改 `CardsGraphView` 的 JSX 结构。
3. 作为维护者，我希望全局 chrome 状态集中管理，降低新增 UA 工具时的状态耦合。

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- 新增 Cards shell / chrome hook 模块
- Cards 相关测试和 UA parity matrix
- 不触碰后端和 Map 视图

## 约束

- 必须遵守 ADR 0027：Cards 是同一路由上的 Graph View Variant，不是第二套图谱。
- 必须遵守 ADR 0024：边和关系解释不能因 UI shell 重构而分叉。
- 必须真实部署到 3000 并用浏览器验证。

## 验收

- Cards 页面打开成功，React Flow 节点和搜索框存在。
- Map/Cards 切换不回退。
- command palette、help、export menu、theme 切换仍可用。
- 代码查看、路径弹窗仍可打开。
- `CardsGraphView.tsx` 编排职责减少，shell 和 chrome 状态有明确 module seam。
- 单测、构建、真实浏览器冒烟通过，console error 为 0。
