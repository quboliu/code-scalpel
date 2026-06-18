# 01 需求分析

## 文档信息

- Task ID: 202606180056-ua-cards-export-menu
- 需求标题: Cards 视图导出菜单
- 日期: 2026-06-18
- 负责人: Codex

## 1. 背景

Cards 视图正在逐步对标 Understand Anything 的完整工具体验。当前 Header 里只有一个 `导出` 按钮，点击后直接下载项目概览 JSON，交互层级偏薄，也不能导出节点和边表，不利于用户把当前大图结构带到外部分析工具。

## 2. 目标与非目标

目标：

- 将单一导出按钮升级为轻量弹出菜单。
- 支持导出 Overview JSON、Nodes CSV、Edges CSV。
- 导出内容复用当前 Cards model，避免新增后端接口。
- 保持中英文文案一致。
- 部署到 3000 并通过真实浏览器验证。

非目标：

- 本轮不实现 PNG/SVG 画布截图导出。
- 本轮不新增后端导出 API。
- 本轮不改图布局算法。

## 3. 用户故事

1. 作为读图用户，我点击 `导出` 后能看到可选导出格式，而不是只能触发一个固定 JSON。
2. 作为分析用户，我能把 Cards 节点和边导出成 CSV，用电子表格或脚本继续分析。
3. 作为中文默认用户，我看到中文菜单；切换英文后菜单文案同步变成英文。

## 4. 输入输出

- 输入：当前 `CardsGraphModel`。
- 输出：
  - `code-scalpel-cards-overview.json`
  - `code-scalpel-cards-nodes.csv`
  - `code-scalpel-cards-edges.csv`

## 5. 影响范围

- Cards Header 导出交互。
- Cards locale。
- Cards CSS。
- 不影响 Map 视图。

## 6. 约束

- 不引入新增依赖。
- 不新增后端接口。
- 导出 CSV 必须做基础转义，避免逗号、引号、换行破坏格式。
- 必须做 3000 live 症状级验证。

## 7. 风险

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 菜单遮挡或不能关闭 | Header 体验退化 | 使用 document 外点击和 Escape 关闭 |
| CSV 转义不完整 | 外部工具解析失败 | 集中实现 `csvEscape` |
| 导出内容过大 | 浏览器卡顿 | 仅导出现有 model 摘要字段，本轮不导源码 |

## 8. 验收标准

- 点击 Header `导出` 后出现菜单。
- 菜单包含 Overview JSON、Nodes CSV、Edges CSV。
- 点击每项会触发下载。
- 点击外部或 Escape 可关闭菜单。
- 中英文文案存在。
- 构建、测试、部署、Puppeteer 冒烟通过。
