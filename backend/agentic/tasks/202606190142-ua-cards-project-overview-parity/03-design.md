# 03 设计方案 —— 固定文件类别顺序并隐藏纯代码类别区块

## 候选方案

### 方案 A：新增项目元数据 props

为 `ProjectOverviewPanel` 增加可选 `projectName`、`projectDescription`、`analyzedAt` props。

优点：贴近 UA 原生顶部项目 metadata。

缺点：实际数据需要从 `GraphView` / `Sidebar` 传入，超出本次“不改 GraphView/Sidebar”的约束；如果只加可选 props 而不接线，真实页面无行为变化。

### 方案 B：调整文件类别 breakdown

保留现有 `fileCategory` 推导，只改变 rows 输出语义：

- 固定按 UA 原生顺序 code、config、docs、infra、data、domain 输出；
- 当非 code 类别全部为 0 时返回空数组，不渲染文件类别区块；
- 仍过滤 count 为 0 的类别。

优点：只改 ProjectOverviewPanel 与测试；真实页面行为直接变化；不需要新增上游数据；对齐 UA 原生局部语义。

缺点：不解决 analyzedAt / frameworks 等仍缺元数据的问题。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `CardsProjectOverviewPanel.tsx` 中引入固定 `FILE_CATEGORY_ORDER`。
2. `buildFileCategoryRows` 先统计所有类别，再判断是否有非 code 类别。
3. 若没有非 code 类别，返回空数组。
4. 若有非 code 类别，按固定顺序输出非零类别 rows，不做数量排序。
5. 更新 ProjectOverview 相关测试：
   - 纯代码 fixture 不渲染文件类别区块。
   - 混合 fixture 渲染文件类别区块，并验证 code 在 config/docs/infra 之前，符合 UA 固定顺序。

## 接口与数据结构

不变。不会修改 `CardsGraphModel`、路由 props 或后端 API。

## 兼容性

展示层行为变化：

- 纯代码项目隐藏文件类别区块。
- 多类别项目顺序从数量排序改为 UA 固定类别顺序。

顶部文件数量、节点统计、语言 chips 与其它概览区块不变。

## 回滚方案

回滚本次提交即可恢复原数量排序与纯代码显示行为。

## 验证方案

- 目标 Vitest：`npx vitest run src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx`
- 前端 lint：`npm run lint`
- 前端 typecheck：`npx tsc --noEmit`

如发现仓库既有 lint warning，只记录，不扩大修复范围。
