# 02 现状分析

## 文档信息

- Task ID: 202606190101-ua-cards-node-color-parity
- 需求标题: UA Cards 节点色彩语义对齐
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: Cards 视图由 `CardsGraphPage` 进入并渲染 `CardsDashboardShell`。
- 关键服务: 无后端服务改动。
- 关键页面: `/codesets/[id]/graph?view=cards`。
- 配置位置: Cards 主题配置在前端 hook 和主题引擎中。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsProjectOverviewPanel.tsx` | 渲染项目概览、文件类别、节点类型分布 | 是 |
| `CardsSelectionInfoPanel.tsx` | 渲染选中节点身份卡与详情 | 是 |
| `cardsThemeEngine.ts` | 输出 UA 风格主题变量 | 否 |
| `ua-cards-theme-engine.test.ts` | 验证主题变量输出 | 可能补充 |
| `ua-cards-selection-info-panel.test.tsx` | 验证节点信息面板 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
CardsGraphPage
  -> CardsDashboardShell 注入主题变量
  -> CardsSidebar
  -> ProjectOverviewPanel / InfoPanel
  -> inline style 渲染统计色点、进度条、身份卡标签
```

### 2.2 关键调用说明

- `CardsDashboardShell` 已经通过 `buildCardsThemeVariables()` 在根节点注入 `--color-node-*`。
- `ProjectOverviewPanel` 仍在组件内定义 `FILE_CATEGORY_COLORS` 和硬编码 typeRows 颜色。
- `InfoPanel` 的 package/file/layer 身份卡使用模型色彩，symbol 身份卡固定使用 `#5a9e6f`。

## 3. 当前实现机制

### 3.1 功能行为

- 主题菜单能改变根 CSS 变量。
- 概览统计和身份卡能显示色点、进度条和类型 badge。
- 这些局部颜色不完全跟随主题变量。

### 3.2 关键逻辑

- 文件类别由 `fileCategory()` 根据路径和扩展名归类。
- 节点类型分布目前只区分 package/file/symbol 三类。
- 符号复杂度和关系数量由已有模型计算。

### 3.3 已有保护/约束

- 已有主题引擎单测确认变量存在。
- 已有 InfoPanel 单测覆盖空态、包、文件、符号详情。
- 已有 DashboardShell 单测确认主题变量被注入。

## 4. 已知问题

- `ProjectOverviewPanel` 内部硬编码 `#d4a574`、`#4a7c9b`、`#5a9e6f` 等色值。
- `FILE_CATEGORY_COLORS` 组件内私有，后续无法在其他 Cards 模块复用。
- 符号身份卡不区分 Method、Class、Struct、Interface、Enum、Constant 等类型。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards 主题引擎。
- Cards 概览面板。
- Cards 选择信息面板。

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 无新增配置。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖 Cards 模型中的 selection、file、symbol kind 信息。
- 依赖主题引擎提供 `--color-node-*` 变量。

### 6.2 下游影响

- 侧栏概览和信息面板视觉会更贴近主题变量。
- 画布节点、搜索、关系、导出、后端接口不受影响。

## 7. 现状结论

- 当前方案是否满足需求: 部分满足。主题变量存在，但没有贯穿消费。
- 主要缺口: 色彩语义分散且硬编码。
- 后续设计重点: 建立集中映射，替换局部硬编码，并补组件测试。
